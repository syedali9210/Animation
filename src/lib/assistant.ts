"use client";
import { useSyncExternalStore } from "react";
import { mentionedPiece, namedPiece, preset, sanitize, SPECS, specById } from "@/specs";
import { play } from "./sound";
import { SHELVES, type Spec, type Values } from "@/specs/types";
import { adjust, adjustments, applyFeeling, meaning, offlineAgent, show, wantsChange, type Feeling, type Reply } from "./agent";
import { galleryBrief, pickBrief, shortBrief } from "./brief";
import { isNative, native } from "./native";
import { glideTo, readGoal, undoChange } from "./store";
import { getUI, go, openWhy, placeOf, setUI } from "./ui";

/** One value the assistant moved, and where it was before. */
export interface Diff { key: string; from: unknown; to: unknown; reason: string }
export interface Msg {
  who: "you" | "feel";
  text: string;
  piece?: string;
  diffs?: Diff[];
  undone?: boolean;
  next?: string[];
}
type Outcome = Omit<Msg, "who">;

interface Talk {
  log: Msg[];
  busy: boolean;
  listening: boolean;
  /** What the microphone has made out so far. */
  heard: string;
  /** Who answered last. */
  voice: "claude" | "apple" | "rules" | null;
}

let talk: Talk = { log: [], busy: false, listening: false, heard: "", voice: null };
const START = talk;
const subs = new Set<() => void>();
function set(patch: Partial<Talk>) {
  talk = { ...talk, ...patch };
  subs.forEach((f) => f());
}
export function useTalk<T>(pick: (t: Talk) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => void subs.delete(cb); }, () => pick(talk), () => pick(START));
}
const add = (m: Msg) => set({ log: [...talk.log.slice(-40), m] });

/** A clean slate. */
export const startOver = () => set({ log: [], voice: null });

/* Everything that can be done by asking, whether the asking comes from the bar, a menu or Siri. */

export type Command =
  | { do: "open"; id: string; speed?: number }
  | { do: "go"; to: "next" | "previous" | "gallery" | "rules" | "keyframes" }
  | { do: "shelf"; shelf: string }
  | { do: "panel"; panel: "properties" | "code" | "timeline" | "sidebar" | "everything" | "why" | "ask"; on: boolean }
  | { do: "speed"; speed: number }
  | { do: "play"; on: boolean }
  | { do: "replay" }
  | { do: "compare"; on: boolean }
  | { do: "undo" }
  | { do: "set"; id?: string; values: Values }
  | { do: "feel"; id?: string; feeling: Feeling; amount?: number }
  | { do: "reset"; id?: string }
  | { do: "ask"; id?: string; text: string };

const here = () => {
  const { id } = placeOf(location.pathname);
  return id ? specById(id) : undefined;
};

/** Make the changes a reply proposes, and write down what each value was. */
function change(spec: Spec, r: Reply): Outcome {
  const now = readGoal(spec);
  const diffs = r.changes.flatMap((c): Diff[] => {
    const to = sanitize(spec, c.key, c.value);
    return to === undefined || to === now[c.key] ? [] : [{ key: c.key, from: now[c.key], to, reason: c.reason }];
  });
  if (diffs.length) {
    glideTo(spec, Object.fromEntries(diffs.map((d) => [d.key, d.to])));
  }
  return { text: r.reply.replace(/\s*—\s*/g, ", "), diffs, next: r.next, piece: spec.id };
}

export function undo(i: number) {
  const m = talk.log[i];
  const spec = m?.piece ? specById(m.piece) : undefined;
  if (!spec || !m.diffs?.length || m.undone) return false;
  glideTo(spec, Object.fromEntries(m.diffs.map((d) => [d.key, d.from])));
  set({ log: talk.log.map((x, j) => (j === i ? { ...x, undone: true } : x)) });
  return true;
}

const SPEED_NAME: Record<string, string> = { "0.25": "Quarter speed.", "0.5": "Half speed.", "1": "Full speed." };
const nothingOpen: Outcome = { text: "Open a piece first, then I can change it.", next: ["Open Toast stack", "Show gestures"] };

/** Leaving the gallery loads the stage, so the address takes a moment to catch up. */
async function arrive(id: string) {
  go(`/play/${id}`);
  for (let i = 0; i < 80 && here()?.id !== id; i++) await new Promise((r) => setTimeout(r, 25));
}

async function perform(c: Command): Promise<Outcome> {
  const spec = ("id" in c && c.id ? specById(c.id) : undefined) ?? here();
  if ("id" in c && c.id && spec && here()?.id !== spec.id) await arrive(spec.id);

  switch (c.do) {
    case "open":
      if (!spec) return { text: "I don’t have a piece by that name." };
      go(`/play/${spec.id}`);
      setUI({ why: false, playing: true, ...(c.speed ? { speed: c.speed } : {}) });
      return { text: `${spec.name}. ${spec.tagline}.`, piece: spec.id };
    case "go": {
      if (c.to === "gallery" || c.to === "rules" || c.to === "keyframes") {
        go(c.to === "gallery" ? "/" : `/${c.to}`);
        return { text: { gallery: "Back in the gallery.", rules: "The six rules.", keyframes: "How I make an animation, in fourteen decisions." }[c.to] };
      }
      const at = spec ? SPECS.indexOf(spec) : -1;
      const to = SPECS[(at + (c.to === "next" ? 1 : SPECS.length - 1)) % SPECS.length];
      go(`/${getUI().why ? "why" : "play"}/${to.id}`);
      return { text: `${to.name}. ${to.tagline}.`, piece: to.id };
    }
    case "shelf":
      setUI({ shelf: c.shelf });
      go("/");
      return { text: c.shelf === "All" ? "Everything." : `Here’s ${c.shelf}.` };
    case "panel":
      return panel(c.panel, c.on, spec);
    case "speed":
      setUI({ speed: c.speed, playing: true });
      return { text: SPEED_NAME[String(c.speed)] ?? `${c.speed}× speed.` };
    case "play":
      setUI({ playing: c.on });
      return { text: c.on ? "Playing." : "Paused." };
    case "replay":
      setUI({ replays: getUI().replays + 1, playing: true });
      return { text: "From the top." };
    case "compare":
      if (!spec) return nothingOpen;
      setUI({ compare: c.on, why: false });
      return { text: c.on ? "Yours on the left, the badly made one on the right." : "Just yours." };
    case "undo": {
      if (!spec || !undoChange(spec)) return { text: "There’s nothing to undo." };
      play("undo");
      // If that took back something the assistant did, its message should say so.
      const now = readGoal(spec);
      set({ log: talk.log.map((m) => (m.piece === spec.id && m.diffs?.length && m.diffs.every((d) => now[d.key] === d.from) ? { ...m, undone: true } : m)) });
      return { text: "Undone." };
    }
    case "set":
      if (!spec) return nothingOpen;
      return change(spec, { reply: "Done.", changes: Object.entries(c.values).map(([key, value]) => ({ key, value, reason: "You asked for it." })) });
    case "feel":
      if (!spec) return nothingOpen;
      return change(spec, applyFeeling(spec, readGoal(spec), c.feeling, c.amount ?? 1));
    case "reset":
      if (!spec) return nothingOpen;
      return change(spec, { reply: "Back where I’d leave it.", changes: Object.entries(preset(spec, "tuned")).map(([key, value]) => ({ key, value, reason: "Back to tuned." })) });
    case "ask":
      return answer(c.text, spec);
  }
}

function panel(which: Extract<Command, { do: "panel" }>["panel"], on: boolean, spec?: Spec): Outcome {
  if (which === "sidebar") {
    setUI({ sidebar: on });
    return { text: on ? "Every piece, on the left." : "Closed." };
  }
  if (which === "ask") {
    setUI({ ask: on });
    return { text: on ? "I’m listening." : "Closed." };
  }
  if (!spec) return nothingOpen;
  if (which === "everything") {
    setUI({ clean: !on });
    return { text: on ? "Everything’s back." : "All yours. Press Escape to bring things back." };
  }
  if (which === "why") {
    openWhy(on);
    return { text: on ? `${spec.name}: the problem it answers, and why it works.` : "Closed." };
  }
  if (which === "timeline") setUI({ timeline: on, ask: on ? false : getUI().ask, clean: false });
  else {
    if (getUI().why) openWhy(false);
    setUI({ side: on ? which : null, clean: false });
  }
  return { text: on ? "There you go." : "Closed." };
}

/* Asking in words. */

const POLITE = /^(hey |hi |ok |okay )?(feel |siri )?((please|can you|could you|would you|will you|i want to|i'd like to|let's|let me|now|just) )*/;
const plain = (s: string) =>
  s.toLowerCase().replace(/[’]/g, "'").replace(/[.!,]+(\s|$)/g, " ").replace(/\s+/g, " ").trim().replace(POLITE, "").replace(/ please$/, "");

const speedIn = (t: string) =>
  /\bslow(ed)?[- ]?mo(tion)?\b|\bquarter[- ]speed\b/.test(t) ? 0.25
  : /\bhalf[- ]speed\b/.test(t) ? 0.5
  : /\b(normal|full|regular|real)[- ](speed|time)\b/.test(t) ? 1 : undefined;

const PANELS: Record<string, Extract<Command, { do: "panel" }>["panel"]> = {
  code: "code", properties: "properties", controls: "properties", sliders: "properties", settings: "properties", options: "properties",
  timeline: "timeline", sidebar: "sidebar", list: "sidebar", explanation: "why", why: "why", story: "why", "the story": "why",
  everything: "everything", "the ui": "everything", ui: "everything", interface: "everything", panels: "everything", chat: "ask",
};
const PANEL = Object.keys(PANELS).join("|");
const SHOW = new RegExp(`^(show|open|view|see|bring back|bring up)( me)?( the)? (${PANEL})( panel| again)?$`);
const HIDE = new RegExp(`^(hide|close|collapse|dismiss|clear)( the)? (${PANEL})( panel)?$`);

/** A sentence that means one definite thing. Anything else is for the model. */
export function understand(text: string): Command | null {
  const t = plain(text);
  let m: RegExpExecArray | null;

  if (/^undo( that| it| the last one)?$/.test(t)) return { do: "undo" };
  if (/^(go to the |open the |show me the |show the )?next( one| piece)?$/.test(t)) return { do: "go", to: "next" };
  if (/^(go (to the )?|open the |show me the |show the )?(previous|back|last one)( one| piece)?$/.test(t)) return { do: "go", to: "previous" };
  if (/^(open |show |go to |show me |back to |take me to )?(the )?(gallery|home|all pieces|all the pieces)$/.test(t)) return { do: "go", to: "gallery" };
  if (/^(open |show |go to |show me |what are )(the )?rules$/.test(t)) return { do: "go", to: "rules" };
  if (/^(open |show |go to |show me |read )?(the )?(keyframes|manifesto|memo|method)$|^how (do you|does a piece|is a piece) (get )?made\??$/.test(t)) return { do: "go", to: "keyframes" };
  if (/^(why|explain( it| this)?|(the |tell me the )?story)$/.test(t)) return { do: "panel", panel: "why", on: true };
  if (/^(focus|full ?screen|zen)( mode)?$/.test(t)) return { do: "panel", panel: "everything", on: false };
  if ((m = SHOW.exec(t))) return { do: "panel", panel: PANELS[m[4]], on: true };
  if ((m = HIDE.exec(t))) return { do: "panel", panel: PANELS[m[3]], on: false };
  if (/^(pause|stop|freeze|hold)( it| the loop| the animation)?$/.test(t)) return { do: "play", on: false };
  if (/^(play|resume|continue|keep going)( it| the loop| the animation)?$/.test(t)) return { do: "play", on: true };
  if (/^(replay|restart|again|play (it )?again|from the top|start over)( it| the loop)?$/.test(t)) return { do: "replay" };
  if (/^(stop comparing|hide the bad one|just mine)$/.test(t)) return { do: "compare", on: false };
  if (/^(compare|show).*\b(side by side|bad (one|version)|badly tuned( one)?|comparison)\b|^compare( it| them| this)?$/.test(t)) return { do: "compare", on: true };
  if (/^reset( it| this| everything)?$/.test(t) && here()) return { do: "reset" };

  const shelf = new RegExp(`^(show|open|see|browse|only|filter by)( me)?( all| only| just)?( the)? (${SHELVES.map((s) => s.toLowerCase().replace(/s$/, "s?")).join("|")})( pieces| ones| interactions| animations)?$`).exec(t);
  if (shelf) return { do: "shelf", shelf: SHELVES.find((s) => s.toLowerCase().startsWith(shelf[5].slice(0, 5)))! };

  m = /^(open|show|go to|switch to|take me to|bring up|play|load|try|see)( me)?( the| a)? (.+?)( piece| one| demo| animation| interaction)?( (at|in) [\w- ]+)?$/.exec(t);
  const spec = m ? namedPiece(m[4]) : namedPiece(t);
  if (spec && (m || t.split(" ").length < 4)) return { do: "open", id: spec.id, speed: speedIn(t) };

  const speed = speedIn(t);
  if (speed) return { do: "speed", speed };
  return null;
}

interface Thought { reply: string; changes: Reply["changes"] }

const QUESTION = /^(why|what|how|when|which|who|where|is|are|does|do|did|should|explain|tell|describe|compare)\b/;

/* Apple's model, inside the Mac app. One way to put a question to it, and one way to have it choose. */

const apple = async (instructions: string, message: string, history: Msg[]): Promise<Thought | null> => {
  const reply = await native<string>("ask", { instructions, message, history: history.slice(-2).map(({ who, text }) => ({ who, text })) });
  return reply ? { reply, changes: [] } : null;
};

async function applePicks(spec: Spec, values: Values, message: string): Promise<Reply | null> {
  const choices = adjustments(spec).map((a) => a.say);
  if (!choices.length) return null;
  const picks = await native<string[]>("pick", { instructions: pickBrief(spec), message, choices });
  return picks ? adjust(spec, values, picks, message) : null;
}

/** Claude, when the web server has a key. */
async function claude(spec: Spec, values: Values, message: string, history: Msg[]): Promise<Thought | null> {
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: spec.id, values, message, history: history.slice(-8).map(({ who, text }) => ({ who: who === "you" ? "you" : "agent", text })) }),
      signal: AbortSignal.timeout(14_000),
    });
    const data = await res.json();
    return data.offline ? null : data;
  } catch {
    return null;
  }
}

async function answer(message: string, at?: Spec): Promise<Outcome> {
  const other = mentionedPiece(message);
  let spec = at;
  // "Make the toast bouncier", said from somewhere else.
  if (other && other.id !== at?.id && (!at || offlineAgent(other, readGoal(other), message).changes.length)) {
    spec = other;
    go(`/play/${other.id}`);
  }
  if (!spec) return browse(message);

  const values = readGoal(spec);
  const history = talk.log.filter((m) => !m.piece || m.piece === spec.id).slice(0, -1);
  const known = offlineAgent(spec, values, message);

  if (isNative()) {
    if (!known.guess) {
      set({ voice: "rules" });
      return change(spec, known);
    }
    const wants = !QUESTION.test(plain(message)) && wantsChange(message);
    const picked = wants ? await applePicks(spec, values, message) : null;
    const thought = picked ?? (known.changes.length ? null : await apple(shortBrief(spec, values), message, history));
    set({ voice: thought ? "apple" : "rules" });
    return change(spec, thought ?? known);
  }
  const thought = await claude(spec, values, message, history);
  set({ voice: thought ? "claude" : "rules" });
  return change(spec, thought ?? known);
}

/** A question with no piece open. */
async function browse(message: string): Promise<Outcome> {
  const word = meaning(message);
  if (word) {
    set({ voice: "rules" });
    return { text: word };
  }
  const words = plain(message).split(" ").filter((w) => w.length > 3);
  const score = (s: Spec) => {
    const text = `${s.name} ${s.name} ${s.shelf} ${s.tagline} ${s.explainer.what}`.toLowerCase();
    return words.reduce((n, w) => n + (text.split(w.replace(/s$/, "")).length - 1), 0);
  };
  const found = SPECS.map((s) => [score(s), s] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, s]) => s);
  const thought = isNative() ? await apple(galleryBrief(), message, talk.log.slice(0, -1)) : null;
  set({ voice: thought ? "apple" : "rules" });
  if (thought) {
    const named = SPECS.filter((s) => thought.reply.toLowerCase().includes(s.name.toLowerCase()));
    return { text: thought.reply.replace(/\s*—\s*/g, ", "), next: (named.length ? named : found).slice(0, 3).map((s) => `Open ${s.name}`) };
  }
  if (found.length) return { text: `${found[0].name}: ${found[0].tagline.toLowerCase()}.`, next: found.map((s) => `Open ${s.name}`) };
  return { text: "Open a piece and I can change how it feels, or explain why it works.", next: ["Open Toast stack", "Open Thinking orb", "Show gestures"] };
}

/** Something was typed or spoken. */
export async function send(text: string): Promise<Msg | null> {
  const message = text.trim().slice(0, 500);
  if (!message || talk.busy) return null;
  add({ who: "you", text: message, piece: here()?.id });
  set({ busy: true, heard: "" });
  play("send");
  let out: Outcome;
  try {
    const command = understand(message);
    out = command ? await perform(command) : await answer(message, here());
  } catch {
    out = { text: "Something went wrong there. Try that again." };
    play("no");
  }
  const msg: Msg = { who: "feel", ...out };
  add(msg);
  set({ busy: false });
  play("reply");
  return msg;
}

/** Something was asked for exactly, by Siri or a menu. The answer is what Siri says back. */
export async function command(c: Command): Promise<{ reply: string; changes: string[]; piece: string | null }> {
  let out: Outcome;
  if (c.do === "ask") {
    if (c.id && here()?.id !== c.id) await perform({ do: "open", id: c.id });
    setUI({ ask: true });
    out = (await send(c.text)) ?? { text: "I’m still on your last question." };
  } else {
    out = await perform(c);
    if (out.diffs?.length) {
      add({ who: "feel", ...out });
      setUI({ ask: getUI().ask });
    }
  }
  const spec = out.piece ? specById(out.piece) : undefined;
  return {
    reply: out.text,
    piece: (spec ?? here())?.id ?? null,
    changes: (out.diffs ?? []).map((d) => {
      const p = spec!.params.find((x) => x.key === d.key)!;
      return `${p.label}: ${show(p, d.from)} to ${show(p, d.to)}`;
    }),
  };
}

/* The microphone belongs to the Mac app; it reports back through these two. */

export async function listen() {
  setUI({ ask: true });
  if (talk.listening) {
    await native("listen", { on: false });
    return;
  }
  set({ listening: true, heard: "" });
  const ok = await native<{ ok: boolean; why?: string }>("listen", { on: true });
  if (!ok?.ok) {
    set({ listening: false });
    add({ who: "feel", text: ok?.why ?? "I couldn’t use the microphone. Check Privacy and Security in System Settings." });
  }
}
export function heard(text: string, final: boolean) {
  set({ heard: text, listening: !final });
  if (final && text) send(text);
}
