"use client";
import type { KeyboardEvent, ReactNode } from "react";

/** One spring for every surface in the app: quick, and it never overshoots. */
export const GLIDE = { type: "spring", visualDuration: 0.4, bounce: 0 } as const;

export function Segmented<T extends string>({ label, options, value, onChange, size = "md" }: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  const at = options.findIndex((o) => o.value === value);
  // One stop for Tab. The arrows choose.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = (Math.max(at, 0) + by + options.length) % options.length;
    onChange(options[to].value);
    (e.currentTarget.children[to] as HTMLElement).focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className="flex w-fit rounded-full bg-fill p-0.5">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === Math.max(at, 0) ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`press whitespace-nowrap rounded-full font-medium text-soft hover:text-ink aria-checked:bg-thumb aria-checked:text-ink aria-checked:shadow-chosen ${
            size === "sm" ? "h-7 px-2.5 text-note" : "h-9 px-3.5 text-sm"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One option on a track. The track is the parent's: a row of these sits on one bg-fill. */
export function Chip({ children, pressed, onClick }: { children: ReactNode; pressed?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="press h-8 whitespace-nowrap rounded-full px-3 text-sm font-medium text-soft transition-colors hover:text-ink aria-pressed:bg-chosen aria-pressed:text-on-chosen aria-pressed:shadow-chosen"
    >
      {children}
    </button>
  );
}

export function Button({ children, onClick, pressed, tone = "soft", className = "" }: {
  children: ReactNode; onClick: () => void; pressed?: boolean; tone?: "soft" | "strong"; className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`press rounded-full text-sm font-medium ${
        tone === "strong" ? "h-10 bg-ink px-5 text-bg" : "h-9 bg-fill px-4 text-soft hover:bg-lifted hover:text-ink aria-pressed:bg-chosen aria-pressed:text-on-chosen aria-pressed:shadow-chosen"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** Takes its name from the label that points at its id. */
export function Switch({ id, on, onChange }: { id: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="group relative h-6 w-10 shrink-0 rounded-full bg-lifted transition-colors aria-checked:bg-ink">
      <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-ink transition-[translate,background-color] duration-150 ease-out group-aria-checked:translate-x-4 group-aria-checked:bg-bg" />
    </button>
  );
}

/** A round button that is only an icon, so it always has a name. */
export function IconButton({ label, children, onClick, pressed, disabled, keys, expanded, sound, className = "size-9" }: {
  label: string; children: ReactNode; onClick: () => void; pressed?: boolean; disabled?: boolean; keys?: string; expanded?: boolean; sound?: string; className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={keys ? `${label} (${keys})` : label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-keyshortcuts={keys}
      data-sound={sound}
      disabled={disabled}
      onClick={onClick}
      className={`press grid shrink-0 place-items-center rounded-full text-soft hover:bg-fill hover:text-ink disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-lifted aria-pressed:text-ink ${className}`}
    >
      {children}
    </button>
  );
}

export const GLYPH = {
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M8.5 5.5v13M15.5 5.5v13",
  back: "M14.5 6 8.5 12l6 6",
  next: "M9.5 6l6 6-6 6",
  /** Back up to where you came from. */
  out: "M9 5 4.5 9.5 9 14M5 9.5h9.5a5 5 0 0 1 5 5V19",
  down: "M6 9.5l6 6 6-6",
  grid: "M5 5h14v14H5zM5 9.7h14M5 14.3h14M9.7 5v14M14.3 5v14",
  ghosts: "M4 8h8v8H4zM9 5.5h6.5V12M13 3.5h7V10",
  close: "M7 7l10 10M17 7 7 17",
  sidebar: "M6.5 4.5h11a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V7a2.5 2.5 0 0 1 2.5-2.5ZM9.5 4.5v15",
  home: "M4.5 11 12 4.5l7.5 6.5M6.5 9.5V18A1.5 1.5 0 0 0 8 19.5h8a1.5 1.5 0 0 0 1.5-1.5V9.5",
  sound: "M4.5 9.5v5h3.2L12 18V6L7.7 9.5ZM15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.4 7.4 0 0 1 0 10.4",
  mute: "M4.5 9.5v5h3.2L12 18V6L7.7 9.5ZM15.5 9.75l4.5 4.5M20 9.75l-4.5 4.5",
  sun: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM12 3.5v1.5M12 19v1.5M3.5 12H5M19 12h1.5M6 6l1.06 1.06M16.94 16.94 18 18M6 18l1.06-1.06M16.94 7.06 18 6",
  moon: "M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1Z",
  compare: "M12 3.5v17M9 6.5H6A1.5 1.5 0 0 0 4.5 8v8A1.5 1.5 0 0 0 6 17.5h3M15 6.5h3A1.5 1.5 0 0 1 19.5 8v8a1.5 1.5 0 0 1-1.5 1.5h-3",
  code: "M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5",
  sliders: "M4 8h9M17 8h3M4 16h3M11 16h9M15 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  expand: "M9.5 4.5h-5v5M14.5 4.5h5v5M9.5 19.5h-5v-5M14.5 19.5h5v-5",
  shrink: "M4.5 9.5h5v-5M19.5 9.5h-5v-5M4.5 14.5h5v5M19.5 14.5h-5v5",
  mic: "M12 15a3 3 0 0 0 3-3V7a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V20.5",
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM16 16l4 4",
  reset: "M5.5 4.5v4.5H10M5.8 9a7.5 7.5 0 1 1-1.2 4.5",
  tracks: "M4 7h9M4 12h16M4 17h6",
  /** Two keyframes on a track, the first easing into the second: how every animation tool marks a decision. */
  keyframes: "M8.5 6.5 14 12l-5.5 5.5L3 12ZM14 12h1M18.5 8.5 22 12l-3.5 3.5L15 12Z",
};

/** Six dots: this thing can be moved. */
export function Grip() {
  return (
    <svg aria-hidden viewBox="0 0 12 18" width={10} height={15} fill="currentColor">
      {[3, 9, 15].flatMap((y) => [2.5, 9.5].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r={1.6} />))}
    </svg>
  );
}

/** The assistant. Four colors turning inside a drop of glass. */
export function Orb({ size = 24, busy = false }: { size?: number; busy?: boolean }) {
  return <span aria-hidden className="orb" data-busy={busy} style={{ width: size, height: size }} />;
}
