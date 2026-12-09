"use client";
import { AnimatePresence, MotionConfig } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { command, heard, listen, useTalk, type Command } from "@/lib/assistant";
import { AI } from "@/lib/features";
import { isNative, native } from "@/lib/native";
import { readGoal, onValues } from "@/lib/store";
import { getUI, isLetter, isTyping, loadKept, onUI, passBy, placeOf, setNavigator, setUI, useUI } from "@/lib/ui";
import { startSound } from "@/lib/sound";
import { specById } from "@/specs";
import { FloatingAsk } from "./Ask";
import { Menu } from "./Menu";

/** Keeps the Mac app told what is on screen, and lets it drive. */
function useBridge(path: string) {
  const router = useRouter();
  useEffect(() => setNavigator((href) => router.push(href)), [router]);

  useEffect(() => {
    (window as any).__feel = {
      command: (c: Command) => command(c),
      heard,
      listen,
      // In a text field, undo belongs to the typing.
      undo: () => (document.activeElement?.matches("input:not([type=range]), textarea") ? void document.execCommand("undo") : void command({ do: "undo" })),
    };
    if (!isNative()) return;
    let pending = 0;
    // A timer, not a frame: there are no frames while the window is hidden, and Siri may be waiting.
    const tell = () => {
      clearTimeout(pending);
      pending = window.setTimeout(() => {
        const { view, id } = placeOf(location.pathname);
        const spec = id ? specById(id) : undefined;
        const { why, side, ask, timeline, sidebar, compare, clean, playing, speed } = getUI();
        native("state", {
          view, id, values: spec ? readGoal(spec) : {},
          changed: spec ? spec.params.filter((p) => readGoal(spec)[p.key] !== p.tuned).map((p) => p.label) : [],
          ui: { why, side, ask, timeline, sidebar, compare, clean, playing, speed },
        });
      });
    };
    tell();
    const stop = [onUI(tell), onValues(tell)];

    // The strip along the top moves the window, the way a title bar does.
    const down = (e: MouseEvent) => {
      const t = e.target as Element;
      if (e.button || !t.closest("[data-drag]") || t.closest("a, button, input, [role=group], h1")) return;
      native(e.detail === 2 ? "zoom" : "drag");
    };
    // A browser's menu, with Reload in it, has no place in an app.
    const menu = (e: MouseEvent) => {
      if (!(e.target as Element).closest("input, textarea, pre, .copyable")) e.preventDefault();
    };
    window.addEventListener("mousedown", down);
    window.addEventListener("contextmenu", menu);
    return () => {
      stop.forEach((f) => f());
      clearTimeout(pending);
      window.removeEventListener("mousedown", down);
      window.removeEventListener("contextmenu", menu);
    };
  }, [path]);
}

/** Keys on pages that have no stage: S for the list of pieces, Esc to close things, and the assistant if there is one. */
function PageAsk() {
  const open = useUI((s) => s.ask);
  const [focusKey, setFocusKey] = useState(0);
  useEffect(() => {
    if (open) setFocusKey((k) => k + 1);
  }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = isTyping(e.target);
      const letter = !typing && !e.repeat && isLetter(e);
      if (AI && (((e.metaKey || e.ctrlKey) && e.key === "k") || (e.key === "/" && letter))) {
        e.preventDefault();
        setUI({ ask: true });
        setFocusKey((k) => k + 1);
      } else if (e.key === "Escape") setUI(getUI().sidebar ? { sidebar: false } : { ask: false });
      else if (e.key === "s" && letter) setUI({ sidebar: !getUI().sidebar });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return AI ? <AnimatePresence>{open && <FloatingAsk key="ask" focusKey={focusKey} />}</AnimatePresence> : null;
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const listening = useTalk((t) => t.listening);
  useBridge(path);
  // Before the page is drawn, so a back button never shows where it went before for a frame.
  useLayoutEffect(() => passBy(path), [path]);
  useEffect(loadKept, []);
  useEffect(startSound, []);
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Menu />
      {!placeOf(path).id && <PageAsk />}
      <span aria-hidden className="glow glow-window" data-on={listening} />
    </MotionConfig>
  );
}
