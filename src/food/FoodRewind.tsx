"use client";
import { useEffect, useRef, useState } from "react";
import { GLYPH } from "@/components/ui";
import { Icon } from "@/pieces/kit";
import { CHAPTERS, chapterAt } from "./chapters";
import { Handheld } from "./Handheld";

/** The whole year, on a phone, with its pages listed beside it. */
export function FoodRewind() {
  const film = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  /* It plays itself, unless you've asked for less motion. */
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) film.current!.play().catch(() => {});
  }, []);

  const toggle = () => {
    const f = film.current!;
    if (f.paused) f.play().catch(() => {});
    else f.pause();
  };
  const open = (i: number) => {
    const f = film.current!;
    f.currentTime = CHAPTERS[i][0];
    setOn(i);
    f.play().catch(() => {});
  };

  return (
    <div className="mx-auto grid max-w-wide items-center gap-x-16 gap-y-10 md:grid-cols-[auto_1fr]">
      <div className="mx-auto h-[min(76svh,720px)]">
        <Handheld>
          <video
            ref={film}
            src="/food/rewind.mp4"
            poster="/food/poster.webp"
            muted
            playsInline
            preload="metadata"
            aria-label="A recording of the food rewind, played from start to finish. It has no sound."
            className="size-full object-cover"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => !e.currentTarget.seeking && setOn(chapterAt(e.currentTarget.currentTime))}
            onError={() => setFailed(true)}
          />
        </Handheld>
      </div>
      <div>
        <h1 className="text-5xl font-semibold leading-none tracking-display">Food rewind</h1>
        <p className="pt-4 text-lead text-soft">A year of food orders, told as a story you swipe through. You put a ticket in the machine, and it hands you your year back.</p>
        <p className="pt-3 text-copy text-soft">It’s an iPhone app, drawn and animated in SwiftUI. This is a recording of it. The food app and the numbers are made up.</p>
        {failed ? (
          <p role="alert" className="pt-6 text-copy">The film didn’t load. Reload the page to try again.</p>
        ) : (
          <button type="button" onClick={toggle} className="press mt-6 flex h-11 items-center gap-2 rounded-full bg-chosen pl-4 pr-5 text-sm font-medium text-on-chosen shadow-chosen">
            <Icon d={playing ? GLYPH.pause : GLYPH.play} size={18} />
            {playing ? "Pause" : "Play"}
          </button>
        )}
        <h2 className="pb-2 pt-8 text-copy font-medium">Go to a page</h2>
        <ol className="-mx-3 grid gap-x-2 lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-5">
          {CHAPTERS.map(([at, name], i) => (
            <li key={at}>
              <button
                type="button"
                aria-current={i === on ? "step" : undefined}
                disabled={failed}
                onClick={() => open(i)}
                className="press flex h-11 w-full items-center gap-3 rounded-tab px-3 text-left text-copy text-soft hover:bg-fill hover:text-ink aria-[current]:bg-fill aria-[current]:text-ink disabled:pointer-events-none disabled:opacity-50"
              >
                <span aria-hidden className="w-5 tabular-nums">{i + 1}</span>
                {name}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
