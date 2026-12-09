"use client";
import { useMemo } from "react";
import { useFramework } from "@/lib/store";
import { setUI } from "@/lib/ui";
import { Icon } from "@/pieces/kit";
import { codeCtx, plain } from "@/specs/code";
import { frameworkLabel, FRAMEWORKS, type Spec, type Values } from "@/specs/types";
import { CodeBlock, CopyButton } from "../Code";
import { GLYPH, IconButton, Segmented } from "../ui";

export function CodePanel({ spec, values }: { spec: Spec; values: Values }) {
  const [favorite, setFavorite] = useFramework();
  const has = FRAMEWORKS.filter((f) => spec.code[f.id]);
  // The one you picked last time, if this piece comes in it.
  const framework = spec.code[favorite] ? favorite : has[0].id;
  const gen = spec.code[framework]!;
  const code = useMemo(() => gen(codeCtx(values)), [gen, values]);
  const label = frameworkLabel(framework), only = has.length === 1;
  return (
    <section aria-label="Code" className="flex h-full flex-col">
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 pl-4 pr-2.5">
        <h2 className="text-copy font-medium">{only ? `${label} code` : "Code"}</h2>
        {!only && <Segmented label="Framework" size="sm" value={framework} onChange={setFavorite} options={has.map((f) => ({ value: f.id, label: f.label }))} />}
        <IconButton label="Close code" onClick={() => setUI({ side: null })} className="size-8"><Icon d={GLYPH.close} size={16} width={2} /></IconButton>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col px-2 pb-2 [&>pre]:min-h-0 [&>pre]:flex-1 [&>pre]:bg-bg/50">
        <CodeBlock code={code} label={`${spec.name} in ${label}`} />
        <div className="absolute bottom-5 right-5"><CopyButton text={() => plain(code)} label="Copy" /></div>
      </div>
    </section>
  );
}
