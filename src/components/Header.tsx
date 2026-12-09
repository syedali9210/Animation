"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTalk } from "@/lib/assistant";
import { AI } from "@/lib/features";
import { placeOf, setKept, setTheme, setUI, useTheme, useUI } from "@/lib/ui";
import { Icon } from "@/pieces/kit";
import { GLYPH, IconButton, Orb } from "./ui";

export const PILL = "surface flex h-11 items-center rounded-full p-1";

/** Where the back button goes, named for the place, and whether Esc does the same. */
export interface Back { label: string; onClick: () => void; esc?: boolean }

const LINK = "press grid size-9 place-items-center rounded-full text-soft hover:bg-fill hover:text-ink";

/**
 * Opens the list of pieces, goes home, and opens Keyframes, the way I make an animation. Home hides at home;
 * Keyframes stays and shows it's where you are. On a piece, the way back out of it sits underneath.
 */
export function Wayfinding({ home, back, keyframes = true }: { home: boolean; back?: Back; keyframes?: boolean }) {
  const open = useUI((s) => s.sidebar);
  const here = placeOf(usePathname()).view === "keyframes";
  return (
    <div className="relative shrink-0">
      <div className={`${PILL} pointer-events-auto`}>
        <IconButton label="All pieces" keys="S" expanded={open} sound="none" onClick={() => setUI({ sidebar: !open })}><Icon d={GLYPH.sidebar} size={18} /></IconButton>
        {home && (
          <Link href="/" aria-label="Home" title="Home" className={LINK}>
            <Icon d={GLYPH.home} size={18} />
          </Link>
        )}
        {keyframes && (
          <Link
            href="/keyframes"
            aria-label="Keyframes: how I make an animation"
            aria-current={here ? "page" : undefined}
            title="Keyframes"
            className={`${LINK} aria-[current]:bg-fill aria-[current]:text-ink`}
          >
            <Icon d={GLYPH.keyframes} size={18} />
          </Link>
        )}
      </div>
      {back && (
        <button
          type="button"
          aria-label={`Back to ${back.label}`}
          aria-keyshortcuts={back.esc ? "Escape" : undefined}
          title={`Back to ${back.label}${back.esc ? " (Esc)" : ""}`}
          onClick={back.onClick}
          // No pill: it's a way out, not a control. The icon sits under the sidebar icon above it, and the whole
          // 44 px row takes the tap even though only the words show.
          className="press pointer-events-auto absolute left-0 top-full flex h-11 max-w-60 items-center gap-1.5 rounded-full pl-3.5 pr-3 text-copy text-soft transition-colors hover:text-ink"
        >
          <Icon d={GLYPH.out} size={16} width={2} />
          <span className="truncate">{back.label}</span>
        </button>
      )}
    </div>
  );
}

/** Light or dark. It shows the one you're in and says what pressing it does, the same as the sound button. */
export function ThemeButton() {
  const light = useTheme() === "light";
  return (
    <IconButton label={light ? "Switch to dark" : "Switch to light"} onClick={() => setTheme(light ? "dark" : "light")}>
      <Icon d={light ? GLYPH.sun : GLYPH.moon} size={18} />
    </IconButton>
  );
}

export function SoundButton() {
  const on = useUI((s) => s.sound);
  return (
    <IconButton label={on ? "Turn sound off" : "Turn sound on"} sound={on ? "off" : "on"} onClick={() => setKept("sound", !on)}>
      <Icon d={on ? GLYPH.sound : GLYPH.mute} size={18} />
    </IconButton>
  );
}

/** The assistant's button. Only in a build that has one. */
export function AskButton({ className = "" }: { className?: string }) {
  const ask = useUI((s) => s.ask);
  const busy = useTalk((t) => t.busy);
  return (
    <button
      type="button"
      data-sound="none"
      aria-label="Ask the assistant"
      aria-keyshortcuts="Meta+K"
      title="Ask (⌘K)"
      aria-expanded={ask}
      onClick={() => setUI({ ask: !ask })}
      className={`surface press grid size-11 shrink-0 place-items-center rounded-full ${className}`}
    >
      <Orb size={26} busy={busy} />
    </button>
  );
}

/** Along the top of home and the rules. */
export function Header() {
  const { view } = placeOf(usePathname());
  return (
    <header data-drag className="under-glass sticky top-0 z-40 flex h-[76px] items-center gap-2 px-4">
      <span className="lights" />
      <Wayfinding home={view !== "gallery"} />
      <div className="flex-1" />
      <div className={PILL}><ThemeButton /><SoundButton /></div>
      {AI && <AskButton />}
    </header>
  );
}
