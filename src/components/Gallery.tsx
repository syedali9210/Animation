"use client";
import { animate, AnimatePresence, motion, stagger } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useReducedMotion } from "@/engine/hooks";
import { useValues } from "@/lib/store";
import { leaveFrom, setUI, useUI } from "@/lib/ui";
import { PIECES } from "@/pieces";
import { SPECS, specById } from "@/specs";
import { SHELVES, type Spec } from "@/specs/types";
import { LivePiece } from "./Frame";
import { Header } from "./Header";
import { FOOD, HOME, type Size } from "./home";
import { FoodCard } from "@/food/FoodCard";

const KINDS = ["All", ...SHELVES];
const SIZE: Record<Size, string> = { small: "", wide: "col-span-2", tall: "row-span-2", large: "col-span-2 row-span-2", phone: "col-span-2 row-span-3 sm:col-span-1 sm:row-span-2 lg:col-span-2 lg:row-span-3", screen: "col-span-2 row-span-2 md:col-span-3" };
const ALL = [...HOME, ...SPECS.filter((s) => !HOME.some(([id]) => id === s.id)).map((s) => [s.id, "small"] as [string, Size])].flatMap(([id, size]) => {
  const spec = specById(id);
  return spec || id === FOOD ? [{ id, spec, size }] : [];
});
/** The bird, for anything SwiftUI draws. */
const SWIFT = "M13.5 3.4c4.2 2.5 6.6 7.2 5.6 11.1l-.1.3c2.1 2.5 1.5 5.3 1.3 4.8-1.1-2.1-3.1-1.6-4.1-1.1l-.3.2c-2.1 1.1-5 1.2-7.8 0a12.6 12.6 0 0 1-5.7-4.9c.7.5 1.4.9 2.1 1.3 3 1.4 6.1 1.3 8.2 0-3-2.3-5.6-5.4-7.5-7.9-.4-.4-.7-.9-1-1.4 2.3 2.2 6 4.9 7.4 5.6-2.9-3-5.3-6.6-5.2-6.5 4.4 4.4 8.5 7 8.5 7l.4.2.2-.7c.7-2.6-.1-5.5-2-8Z";

/** Which kind to show. The light slides to whichever one you pick. */
function Filter({ value }: { value: string }) {
  const at = Math.max(0, KINDS.indexOf(value));
  const choose = (i: number) => setUI({ shelf: KINDS[i] });
  // One stop for Tab. The arrows choose.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = (at + by + KINDS.length) % KINDS.length;
    choose(to);
    (e.currentTarget.children[to] as HTMLElement).focus();
  };
  return (
    <div role="radiogroup" aria-label="Kind" onKeyDown={onKey} className="no-scrollbar flex max-w-full overflow-x-auto rounded-full bg-track p-1 ring-1 ring-inset ring-ink/5 max-sm:-mx-1">
      {KINDS.map((kind, i) => (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === at ? 0 : -1}
          onClick={() => choose(i)}
          className="press relative h-9 shrink-0 rounded-full px-4 text-sm font-medium text-soft outline-offset-[-2px] hover:text-ink aria-checked:text-on-chosen"
        >
          {i === at && <motion.span layoutId="kind" aria-hidden className="absolute inset-0 rounded-full bg-chosen shadow-chosen" transition={{ type: "spring", visualDuration: 0.32, bounce: 0.16 }} />}
          <span className="relative">{kind}</span>
        </button>
      ))}
    </div>
  );
}

function Card({ spec }: { spec: Spec }) {
  const values = useValues(spec);
  const well = useRef<HTMLDivElement>(null);
  // The stage opens out of the card you picked.
  const leave = () => {
    const r = well.current!.getBoundingClientRect();
    leaveFrom({ x: r.x, y: r.y, w: r.width, h: r.height });
  };
  return (
    <article aria-label={spec.name} className="card relative flex h-full flex-col p-2.5">
      <div ref={well} data-dark className="well relative z-10 min-h-0 flex-1 overflow-hidden rounded-[16px]">
        <LivePiece id={spec.id} values={values} />
        {PIECES[spec.id].verbs && (
          <span title="Drawn by SwiftUI on the Mac" className="absolute right-2.5 top-2.5 z-10 grid size-6 place-items-center rounded-full bg-[#121110]/85 text-live">
            <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="currentColor"><path d={SWIFT} /></svg>
          </span>
        )}
      </div>
      <h2 className="truncate px-2 pb-1 pt-3 text-base leading-6 tracking-snug">
        <Link href={`/play/${spec.id}`} onClick={leave} className="outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ink">
          {spec.name}
        </Link>
      </h2>
    </article>
  );
}

/** Every piece, all on one wall. */
export function Gallery() {
  const shelf = useUI((s) => s.shelf);
  const list = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const shown = ALL.filter(({ spec }) => shelf === "All" || (spec ? spec.shelf : "Mobile") === shelf);

  useEffect(() => {
    if (reduced) return;
    const first = [...list.current!.querySelectorAll<HTMLElement>(".card")].slice(0, 15);
    animate(first, { opacity: [0, 1], y: [16, 0] }, { type: "spring", visualDuration: 0.45, bounce: 0, delay: stagger(0.025) });
  }, [reduced]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-page px-4 pb-32 sm:px-10">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 pb-8 pt-4 sm:pb-10 sm:pt-8">
          <div>
            <h1 className="text-5xl font-semibold leading-none tracking-display sm:text-6xl">Feel</h1>
            <p className="pt-3 text-lead text-soft">Interactions to touch, tune and take apart.</p>
          </div>
          <Filter value={shelf} />
        </div>
        <p role="status" className="sr-only">{shown.length} pieces</p>
        <div ref={list} className="grid auto-rows-[200px] grid-flow-dense grid-cols-2 gap-3 sm:auto-rows-[224px] sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-3.5">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map(({ id, spec, size }) => (
              <motion.div
                key={id}
                layout="position"
                className={SIZE[size]}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14 } }}
                transition={{ type: "spring", visualDuration: 0.4, bounce: 0.08 }}
              >
                {spec ? <Card spec={spec} /> : <FoodCard />}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </main>
    </>
  );
}
