"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { isNative, native } from "@/lib/native";
import { play } from "@/lib/sound";
import { Icon, ICON } from "@/pieces/kit";
import { CLOSE, codeCtx, OPEN, plain } from "@/specs/code";
import type { Framework, Spec, Values } from "@/specs/types";

const TOKEN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\})|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(import|from|export|function|const|let|return|if|else|for|of|in|new|await|async|type|as|struct|var|some|private|func|guard|case|uniform|float|vec2|vec3|vec4|void|int|true|false|null|nil|self)\b/g;

const STYLE = ["", "text-faint", "text-string", "text-ink"];

interface Run {
  text: string;
  cls: string;
  live: boolean;
}

/** Finds the live numbers, then colors the rest quietly so they stand out. */
function highlight(marked: string): Run[] {
  const live: [number, number][] = [];
  let at = 0, start = 0;
  for (const ch of marked) {
    if (ch === OPEN) start = at;
    else if (ch === CLOSE) live.push([start, at]);
    else at++;
  }
  const code = plain(marked);
  const kind = new Uint8Array(code.length);
  for (const m of code.matchAll(TOKEN)) kind.fill(m[1] ? 1 : m[2] ? 2 : 3, m.index, m.index + m[0].length);
  const hot = new Uint8Array(code.length);
  for (const [a, b] of live) hot.fill(1, a, b);
  const out: Run[] = [];
  for (let i = 0; i < code.length; ) {
    let j = i + 1;
    while (j < code.length && kind[j] === kind[i] && hot[j] === hot[i]) j++;
    out.push({ text: code.slice(i, j), cls: STYLE[kind[i]], live: hot[i] === 1 });
    i = j;
  }
  return out;
}

function Runs({ runs }: { runs: Run[] }) {
  return runs.map((r, i) =>
    r.live ? <span key={i} className="text-live">{r.text}</span> : <span key={i} className={r.cls}>{r.text}</span>,
  );
}

/** The one line of motion code a card shows. */
export function MotionLine({ spec, framework, values }: { spec: Spec; framework: Framework; values: Values }) {
  const gen = spec.line[framework];
  const runs = useMemo(() => (gen ? highlight(gen(codeCtx(values))) : null), [gen, values]);
  if (!runs) return null;
  return (
    <code title={runs.map((r) => r.text).join("")} className="block truncate font-mono text-note text-soft">
      <Runs runs={runs} />
    </code>
  );
}

const GONE = "scale-75 opacity-0 blur-[2px]";

export function CopyButton({ text, label = "Copy" }: { text: () => string; label?: string }) {
  const [state, set] = useState<"idle" | "done" | "failed">("idle");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      data-sound="none"
      className="press flex h-9 items-center gap-2 rounded-lg bg-lifted px-3 text-sm font-medium text-ink"
      onClick={async () => {
        clearTimeout(timer.current);
        try {
          // Inside the Mac app, the app does the copying.
          if (isNative()) await native("copy", { text: text() });
          else await navigator.clipboard.writeText(text());
          set("done");
          play("done");
        } catch {
          set("failed");
          play("no");
        }
        timer.current = window.setTimeout(() => set("idle"), 1600);
      }}
    >
      <span aria-hidden className="grid *:[grid-area:1/1] *:transition-[opacity,scale,filter] *:duration-200 *:ease-out motion-reduce:*:transition-none">
        <Icon d={ICON.copy} size={15} width={2} className={state === "done" ? GONE : ""} />
        <Icon d={ICON.check} size={15} width={2} className={state === "done" ? "" : GONE} />
      </span>
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Couldn’t copy" : label}</span>
    </button>
  );
}

export function CodeBlock({ code, label, prose = false }: { code: string; label: string; prose?: boolean }) {
  const runs = useMemo(() => (prose ? [{ text: code, cls: "", live: false }] : highlight(code)), [code, prose]);
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className="overflow-auto rounded-2xl bg-bg p-4 font-mono text-note leading-relaxed text-soft [tab-size:2]"
    >
      <code><Runs runs={runs} /></code>
    </pre>
  );
}
