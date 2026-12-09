"use client";
import Link from "next/link";
import { useMemo } from "react";
import { AI } from "@/lib/features";
import { preset, SPECS, specById } from "@/specs";
import { RULES, rulesMarkdown, type Rule } from "@/specs/rules";
import type { RuleId } from "@/specs/types";
import { CodeBlock, CopyButton } from "./Code";
import { LivePiece } from "./Frame";
import { Header } from "./Header";

/** The piece that shows each rule best. */
const SHOWS: Record<RuleId, string> = {
  fast: "press", spring: "swipe", ease: "copy", "no-bounce": "toggle", interrupt: "tabs", reduced: "waves",
};

function RuleRow({ rule }: { rule: Rule }) {
  const spec = specById(SHOWS[rule.id])!;
  const values = useMemo(() => preset(spec, "tuned"), [spec]);
  const also = SPECS.filter((s) => s.rules.includes(rule.id) && s.id !== spec.id);
  return (
    <section id={rule.id} className="grid scroll-mt-20 items-center gap-x-14 gap-y-6 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div>
        <h2 className="text-title font-semibold leading-tight tracking-tight">{rule.title}</h2>
        <p className="max-w-[52ch] pt-3 text-lg leading-relaxed text-soft">{rule.body}</p>
        <p className="pt-4 text-copy text-faint">
          {also.length > 3 ? `Also in ${also.length} other pieces, like ` : "Also in "}
          {also.slice(0, 3).map((s, i, all) => (
            <span key={s.id}>
              <Link href={`/why/${s.id}`} className="text-soft underline underline-offset-4 hover:text-ink">{s.name}</Link>
              {i < all.length - 2 ? ", " : i === all.length - 2 ? " and " : "."}
            </span>
          ))}
        </p>
      </div>
      <div className="rounded-card bg-panel p-2">
        <div data-dark className="relative aspect-[3/2] overflow-hidden rounded-well bg-bg">
          <LivePiece id={spec.id} values={values} />
        </div>
      </div>
    </section>
  );
}

export function RulesPage() {
  return (
    <div className="pb-28">
      <Header />
      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        <h1 className="pt-4 text-5xl font-semibold leading-none tracking-display sm:pt-8 sm:text-7xl">Rules</h1>
        <p className="max-w-[46ch] pb-10 pt-4 text-xl text-soft">
          There are six, and every piece is checked against the ones that apply to it.{AI && " The agent gets the same list, so when it tells you something feels off, this is what it means."}
        </p>
        {RULES.map((r) => <RuleRow key={r.id} rule={r} />)}

        <section className="pt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
            <div>
              <h2 className="text-title font-semibold tracking-tight">For your own agent</h2>
              <p className="pt-1 text-lg text-soft">Paste this into CLAUDE.md or whatever yours reads.</p>
            </div>
            <CopyButton text={rulesMarkdown} label="Copy rules" />
          </div>
          <div className="[&>pre]:whitespace-pre-wrap [&>pre]:bg-panel [&>pre]:p-6">
            <CodeBlock prose code={rulesMarkdown()} label="Motion rules as Markdown" />
          </div>
        </section>
      </main>
    </div>
  );
}
