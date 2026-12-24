"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useInView, useReducedMotion } from "@/engine/hooks";
import { Handheld } from "./Handheld";

/** On the home wall: the best of the year, playing round and round while it's on screen. */
export function FoodCard() {
  const [box, inView] = useInView<HTMLElement>();
  const film = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (inView && !reduced) film.current!.play().catch(() => {});
    else film.current!.pause();
  }, [inView, reduced]);
  return (
    <article ref={box} aria-label="Food rewind" className="card relative flex h-full flex-col p-2.5">
      <div data-dark className="well relative min-h-0 flex-1 overflow-hidden rounded-[16px]">
        <div className="absolute inset-x-0 inset-y-[3.5%] flex justify-center">
          <Handheld>
            <video ref={film} src="/food/loop.mp4" poster="/food/poster.webp" muted loop playsInline preload="none" tabIndex={-1} aria-hidden className="size-full object-cover" />
          </Handheld>
        </div>
      </div>
      <h2 className="truncate px-2 pb-1 pt-3 text-base leading-6 tracking-snug">
        <Link href="/food" className="outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ink">
          Food rewind
        </Link>
      </h2>
    </article>
  );
}
