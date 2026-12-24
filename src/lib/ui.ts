"use client";
import { useSyncExternalStore } from "react";
import { native } from "./native";
import { load, save } from "./store";
import { NIGHT, PAPER, SYSTEM_LIGHT, type Theme } from "./theme";

/** What is open around the stage. Lives outside React so Siri, menus and keys can all reach it. */
export interface UI {
  /** The explanation is open. It borrows the panel and the dock, and gives both back. */
  why: boolean;
  /** What the right-hand panel holds when the explanation is closed. */
  side: "properties" | "code" | null;
  /** The dock is the assistant rather than the timeline. */
  ask: boolean;
  /** The timeline is unfolded. */
  timeline: boolean;
  sidebar: boolean;
  /** Yours and a badly tuned one, side by side. */
  compare: boolean;
  /** Everything but the piece is hidden. */
  clean: boolean;
  playing: boolean;
  speed: number;
  /** Goes up each time someone asks for the loop from the top. */
  replays: number;
  ghosts: boolean;
  grid: boolean;
  /** Which category the gallery is showing. */
  shelf: string;
  /** Single keys do things. Dictation types letters too, so this can be switched off. */
  letters: boolean;
  sound: boolean;
  /** 0 to 1. */
  volume: number;
  /** Light or dark everywhere, once someone picks. Until then, whatever the system is. */
  theme: Theme | null;
  /** What the system is set to right now. */
  system: Theme;
}

const START: UI = {
  why: false, side: "properties", ask: false, timeline: true, sidebar: false,
  compare: false, clean: false,
  playing: true, speed: 1, replays: 0, ghosts: false, grid: false, shelf: "All", letters: true, sound: true, volume: 0.6,
  theme: null, system: "dark",
};

let state = START;
const subs = new Set<() => void>();
const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => void subs.delete(cb);
};

export const getUI = () => state;
export const onUI = subscribe;
export function setUI(patch: Partial<UI>) {
  const next = { ...state, ...patch };
  if ((Object.keys(patch) as (keyof UI)[]).every((k) => state[k] === next[k])) return;
  state = next;
  subs.forEach((f) => f());
}
export function useUI<T>(pick: (s: UI) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state), () => pick(START));
}

/* Where we are. The stage reads its piece from the address, so moving between pieces costs no page load. */

export interface Place { view: "gallery" | "play" | "why" | "rules" | "keyframes" | "food"; id: string | null }
export function placeOf(path: string): Place {
  const [, view, id] = path.split("/");
  if ((view === "play" || view === "why") && id) return { view, id };
  return { view: view === "rules" || view === "keyframes" || view === "food" ? view : "gallery", id: null };
}

let navigate: (href: string) => void = (href) => window.location.assign(href);
export const setNavigator = (fn: (href: string) => void) => void (navigate = fn);

/** Go somewhere. Between pieces it only changes the address, which the stage is already watching. */
export function go(href: string) {
  const from = placeOf(location.pathname);
  const to = placeOf(href);
  if (from.view === to.view && from.id === to.id) return;
  if (from.id && to.id) history.pushState(null, "", href);
  else navigate(href);
}

/** For a link to a piece. A plain click loads nothing; holding a key still opens a new tab. */
export const follow = (href: string) => (e: Pick<MouseEvent, "metaKey" | "ctrlKey" | "shiftKey" | "preventDefault">) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  go(href);
};

/** What someone chose to keep between visits. */
type Kept = Pick<UI, "letters" | "sound" | "volume" | "theme">;
const keep = (k: keyof Kept) => `feel.${k}`;
export function loadKept() {
  setUI({
    letters: load(keep("letters"), true),
    // Asking for less motion is usually asking for less of everything, so sound waits to be invited.
    sound: load(keep("sound"), !matchMedia("(prefers-reduced-motion: reduce)").matches),
    volume: load(keep("volume"), START.volume),
    theme: load<UI["theme"]>(keep("theme"), null),
  });
  // Until someone picks, the page goes light and dark with the system, sunset included.
  const system = matchMedia(SYSTEM_LIGHT);
  const follow = () => {
    setUI({ system: system.matches ? "light" : "dark" });
    paint(themeOf(state.theme, state.system));
  };
  follow();
  system.addEventListener("change", follow);
  return () => system.removeEventListener("change", follow);
}
export function setKept<K extends keyof Kept>(key: K, value: Kept[K]) {
  save(keep(key), value);
  setUI({ [key]: value } as Pick<UI, K>);
}

/** Which one is showing. */
export const themeOf = (chosen: UI["theme"], system: Theme): Theme => chosen ?? system;
export const useTheme = () => useUI((s) => themeOf(s.theme, s.system));

/** Everything that has to agree on it: the page, the browser's edges, and the Mac window around them. */
function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", theme === "light" ? PAPER : NIGHT));
  native("theme", { light: theme === "light" });
}

/**
 * The page is told before anything is drawn (see the script in the layout), so there's no flash of the other one.
 * Changing it fades the whole page across, the way the system does, unless less motion was asked for.
 */
export function setTheme(theme: Theme) {
  const apply = () => {
    setKept("theme", theme);
    paint(theme);
  };
  if (!document.startViewTransition || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) apply();
  // A fade the browser skips (the tab went away mid-way) still applies the change. It only shouldn't complain.
  else document.startViewTransition(apply).ready.catch(() => {});
}

/* Where you've been, newest last, so a piece can offer the way back out of it. */
let trail: string[] = [];
const walked = new Set<() => void>();
/** On every change of address. Going back to the place before takes this one off, so back never goes round in a loop. */
export function passBy(path: string) {
  if (trail[trail.length - 1] === path) return;
  trail = trail[trail.length - 2] === path ? trail.slice(0, -1) : [...trail.slice(-29), path];
  walked.forEach((f) => f());
}
/** Out of a piece: the last place that wasn't the piece or its Why page. Home, if the piece was the first place. */
export function useWayOut(id: string) {
  const list = useSyncExternalStore(
    (cb) => {
      walked.add(cb);
      return () => void walked.delete(cb);
    },
    () => trail,
    () => trail,
  );
  for (let i = list.length - 1; i >= 0; i--) if (placeOf(list[i]).id !== id) return list[i];
  return "/";
}

/** Is this a key on its own, and are those on? */
export const isLetter = (e: KeyboardEvent) => state.letters && !e.isComposing && !e.metaKey && !e.ctrlKey && !e.altKey;
/** Somewhere you type, where a key is a letter and not a shortcut. A slider or a color well doesn't count. */
export const isTyping = (t: EventTarget | null) =>
  !!(t as Element | null)?.closest?.("input:not([type=range]):not([type=color]), textarea, select, [contenteditable]:not([contenteditable=false])");

export function openWhy(on: boolean) {
  const { id } = placeOf(location.pathname);
  if (!id) return;
  setUI({ why: on, clean: false });
  go(`/${on ? "why" : "play"}/${id}`);
}

/* The card someone clicked, so the stage can open out of it. */
interface Box { x: number; y: number; w: number; h: number }
let left: { box: Box; at: number } | null = null;
export const leaveFrom = (box: Box) => void (left = { box, at: performance.now() });
export function arriveFrom(): Box | null {
  const from = left && performance.now() - left.at < 1500 ? left.box : null;
  left = null;
  return from;
}

const size = { w: 0, h: 0 };
let shot: { w: number; h: number } | null = null;
/** The window's size, or null before there is one. */
export function useViewport() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    () => {
      if (!shot || size.w !== window.innerWidth || size.h !== window.innerHeight) {
        size.w = window.innerWidth;
        size.h = window.innerHeight;
        shot = { ...size };
      }
      return shot;
    },
    () => null,
  );
}
