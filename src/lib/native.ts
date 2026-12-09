"use client";
import { useSyncExternalStore } from "react";

/** The Mac app around the page, when there is one. */
interface Handler { postMessage(m: unknown): Promise<unknown> }
const handler = (): Handler | undefined =>
  typeof window === "undefined" ? undefined : (window as any).webkit?.messageHandlers?.feel;

export const isNative = () => !!handler();
export const useNative = () => useSyncExternalStore(() => () => {}, isNative, () => false);

/** Ask the Mac app for something. Resolves to null in a browser, or when the app can't. */
export async function native<T = unknown>(type: string, body: Record<string, unknown> = {}): Promise<T | null> {
  try {
    return ((await handler()?.postMessage({ type, ...body })) ?? null) as T | null;
  } catch {
    return null;
  }
}
