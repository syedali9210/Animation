"use client";
import { useCallback, useSyncExternalStore } from "react";
import { easeOut, lerp, mixHex } from "@/engine/math";
import { motion } from "@/engine/spring";
import { preset, sanitize } from "@/specs";
import type { Framework, Spec, Values } from "@/specs/types";

/** One copy of every piece's values. The gallery, stage, code and agent all read this. */
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => void subs.delete(cb);
};

export const onValues = subscribe;

const values = new Map<string, Values>();
const tuned = new Map<string, Values>();
const tunedOf = (s: Spec) => {
  if (!tuned.has(s.id)) tuned.set(s.id, preset(s, "tuned"));
  return tuned.get(s.id)!;
};
const readValues = (s: Spec) => values.get(s.id) ?? tunedOf(s);

/** Where a glide is headed. Anything that records or compares values wants these, not a frame from the middle. */
const goals = new Map<string, Values>();
export const readGoal = (s: Spec) => goals.get(s.id) ?? readValues(s);

/** Which values just changed on their own, so the controls can flash them. */
const flashes = new Map<string, number>();
export const useFlash = (id: string, key: string) =>
  useSyncExternalStore(subscribe, () => flashes.get(`${id}.${key}`) ?? 0, () => 0);

const running = new Map<string, number>();

/** What each piece looked like before each change, newest last. One drag of a slider is one change. */
const past: { id: string; values: Values; key: string; at: number }[] = [];
function remember(s: Spec, key: string) {
  const last = past.at(-1);
  const now = performance.now();
  if (key && last?.id === s.id && last.key === key && now - last.at < 800) {
    last.at = now;
    return;
  }
  past.push({ id: s.id, values: readGoal(s), key, at: now });
  if (past.length > 100) past.shift();
}
/** Take back the last change to this piece. */
export function undoChange(s: Spec) {
  const i = past.findLastIndex((p) => p.id === s.id);
  if (i < 0) return false;
  const [was] = past.splice(i, 1);
  glideTo(s, was.values, false);
  return true;
}

export function setValue(s: Spec, key: string, value: unknown) {
  const v = sanitize(s, key, value);
  if (v === undefined) return;
  if (v !== readGoal(s)[key]) remember(s, key);
  cancelAnimationFrame(running.get(s.id) ?? 0);
  values.set(s.id, { ...readGoal(s), [key]: v });
  goals.delete(s.id);
  emit();
}

/** Glide to new values, the way a hand would, and flash each one. */
export function glideTo(s: Spec, patch: Values, undoable = true) {
  const from = readValues(s);
  const to: Values = { ...readGoal(s) };
  for (const [k, raw] of Object.entries(patch)) {
    const v = sanitize(s, k, raw);
    if (v !== undefined) to[k] = v;
  }
  const goal = readGoal(s);
  if (undoable && Object.keys(to).some((k) => to[k] !== goal[k])) remember(s, "");
  cancelAnimationFrame(running.get(s.id) ?? 0);
  goals.delete(s.id);
  const keys = Object.keys(to).filter((k) => to[k] !== from[k]);
  if (!keys.length) return emit();
  goals.set(s.id, to);
  keys.forEach((k) => k in patch && flashes.set(`${s.id}.${k}`, performance.now()));
  emit();
  const t0 = performance.now();
  const dur = motion.reduced ? 1 : 420;
  const frame = (now: number) => {
    const p = Math.min(1, Math.max(0, (now - t0) / dur));
    const e = easeOut(p);
    const next: Values = { ...readValues(s) };
    for (const k of keys) {
      const type = s.params.find((x) => x.key === k)!.type;
      next[k] = p === 1 ? to[k] : type === "number" ? lerp(from[k], to[k], e) : type === "color" ? mixHex(from[k], to[k], e) : to[k];
    }
    values.set(s.id, next);
    if (p === 1) goals.delete(s.id);
    emit();
    if (p < 1) running.set(s.id, requestAnimationFrame(frame));
  };
  running.set(s.id, requestAnimationFrame(frame));
}

export function useValues(s: Spec) {
  return useSyncExternalStore(subscribe, () => readValues(s), () => tunedOf(s));
}
export function useGoal(s: Spec) {
  return useSyncExternalStore(subscribe, () => readGoal(s), () => tunedOf(s));
}

/* Remembered between visits. Storage can be blocked, so every access is guarded. */

export function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

let framework: Framework | null = null;
export function useFramework() {
  const f = useSyncExternalStore(
    subscribe,
    () => {
      if (!framework) {
        const saved = load<string>("feel.framework", "react");
        framework = saved === "swiftui" || saved === "react-native" ? saved : "react";
      }
      return framework;
    },
    () => "react" as Framework,
  );
  const set = useCallback((x: Framework) => {
    framework = x;
    save("feel.framework", x);
    emit();
  }, []);
  return [f, set] as const;
}

export interface Saved {
  name: string;
  values: Values;
}
let saved: Record<string, Saved[]> | null = null;
const NONE: Saved[] = [];
export function usePresets(id: string) {
  const list = useSyncExternalStore(
    subscribe,
    () => (saved ??= load<Record<string, Saved[]>>("feel.presets", {}))[id] ?? NONE,
    () => NONE,
  );
  const write = (next: Saved[]) => {
    saved = { ...saved, [id]: next };
    save("feel.presets", saved);
    emit();
  };
  return {
    list,
    add: (v: Values) => {
      const used = list.map((p) => Number(p.name.replace("Mine ", "")) || 0);
      write([...list, { name: `Mine ${Math.max(0, ...used) + 1}`, values: { ...v } }]);
    },
    remove: (name: string) => write(list.filter((p) => p.name !== name)),
  };
}
