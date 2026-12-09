"use client";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { show } from "@/lib/agent";
import { play } from "@/lib/sound";
import { glideTo, setValue, useFlash, useGoal, usePresets } from "@/lib/store";
import { setUI } from "@/lib/ui";
import { Icon } from "@/pieces/kit";
import { tuning } from "@/specs";
import type { NumberParam, Param, SelectParam, Spec, Values } from "@/specs/types";
import { Button, Chip, GLYPH, Grip, IconButton, Segmented, Switch } from "../ui";
import { CurveEditor } from "./Curve";

/** Flashes when something other than your hand changed the value. */
function useFresh(spec: Spec, param: Param) {
  const at = useFlash(spec.id, param.key);
  return { key: at, className: at > 0 && performance.now() - at < 1200 ? "flash" : "" };
}

/** The number itself. Click it to type one. */
function Typed({ spec, param, value }: { spec: Spec; param: NumberParam; value: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const fresh = useFresh(spec, param);
  const color = value === param.tuned ? "text-soft" : "text-live";
  if (draft === null) {
    return (
      <button
        key={fresh.key}
        type="button"
        aria-label={`Type a value for ${param.label}, now ${show(param, value)}`}
        onClick={() => setDraft(String(+value.toFixed(3)))}
        className={`absolute inset-y-1.5 right-1.5 z-10 cursor-text rounded-md px-1.5 font-mono text-note hover:bg-ink/10 ${color} ${fresh.className}`}
      >
        {show(param, value)}
      </button>
    );
  }
  const keep = () => {
    if (draft.trim()) setValue(spec, param.key, draft);
    setDraft(null);
  };
  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter") keep();
    if (e.key === "Escape") setDraft(null);
  };
  return (
    <input
      autoFocus
      inputMode="decimal"
      aria-label={param.label}
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d.\-]/g, ""))}
      onBlur={keep}
      onKeyDown={onKey}
      className="absolute inset-y-1.5 right-1.5 z-10 w-16 rounded-md bg-bg px-1.5 text-right font-mono text-note text-ink outline-none ring-1 ring-ink"
    />
  );
}

/** The whole row is the slider. */
function Bar({ spec, param, value, id }: { spec: Spec; param: NumberParam; value: number; id: string }) {
  const at = (v: number) => `${((v - param.min) / (param.max - param.min)) * 100}%`;
  const changed = value !== param.tuned;
  return (
    <div
      className="group relative h-9 overflow-hidden rounded-[10px] bg-fill has-[input[type=range]:focus-visible]:outline-2 has-[input[type=range]:focus-visible]:outline-ink"
      onDoubleClick={() => changed && glideTo(spec, { [param.key]: param.tuned })}
    >
      <div aria-hidden className="absolute inset-y-0 left-0 bg-ink/[0.09] transition-colors group-hover:bg-ink/[0.13]" style={{ width: at(value) }} />
      <span aria-hidden className="absolute inset-y-2 w-0.5 -translate-x-1/2 rounded-full bg-ink opacity-0 transition-opacity group-hover:opacity-70 group-has-[:focus-visible]:opacity-100 group-active:opacity-100" style={{ left: `clamp(3px, ${at(value)}, calc(100% - 3px))` }} />
      {changed && <span aria-hidden className="absolute bottom-0 h-1.5 w-0.5 -translate-x-1/2 bg-faint" style={{ left: at(param.tuned) }} />}
      <label htmlFor={id} className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium">{param.label}</label>
      <input
        id={id}
        type="range"
        className="bar-range"
        min={param.min}
        max={param.max}
        step={param.step}
        value={value}
        aria-valuetext={show(param, value)}
        onChange={(e) => {
          const to = +e.target.value;
          // You feel it when you pass the value it was made for.
          if ((value - param.tuned) * (to - param.tuned) <= 0 && value !== param.tuned) play("snap");
          setValue(spec, param.key, to);
        }}
      />
      <Typed spec={spec} param={param} value={value} />
    </div>
  );
}

function Line({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex h-9 items-center justify-between gap-3 rounded-[10px] bg-fill pl-3 pr-2">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
    </div>
  );
}

function Color({ spec, param, value, id }: { spec: Spec; param: Param; value: string; id: string }) {
  const fresh = useFresh(spec, param);
  return (
    <Line label={param.label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <span key={fresh.key} className={`rounded-md px-1 font-mono text-note ${value === param.tuned ? "text-soft" : "text-live"} ${fresh.className}`}>{value}</span>
        <input id={id} type="color" className="swatch" value={value} onChange={(e) => setValue(spec, param.key, e.target.value)} />
      </div>
    </Line>
  );
}

/** Too many to fit side by side, so they're one under another. */
function List({ spec, param, value }: { spec: Spec; param: SelectParam; value: string }) {
  const at = param.options.findIndex((o) => o.value === value);
  // One stop for Tab, on the first option if nothing is chosen yet. The arrows choose.
  const stop = Math.max(at, 0);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = (at + by + param.options.length) % param.options.length;
    setValue(spec, param.key, param.options[to].value);
    (e.currentTarget.children[to] as HTMLElement).focus();
  };
  return (
    <div role="radiogroup" aria-label={param.label} onKeyDown={onKey} className="overflow-hidden rounded-[10px] bg-fill p-1">
      {param.options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === at}
          tabIndex={i === stop ? 0 : -1}
          onClick={() => setValue(spec, param.key, o.value)}
          className="group/row flex h-8 w-full items-center gap-2.5 rounded-[7px] px-2 text-left text-sm font-medium text-soft outline-offset-[-2px] hover:bg-ink/5 hover:text-ink aria-checked:text-ink"
        >
          <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-full ring-[1.5px] ring-inset ring-faint group-aria-checked/row:bg-ink group-aria-checked/row:ring-ink">
            <span className="size-1.5 rounded-full group-aria-checked/row:bg-bg" />
          </span>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Control({ spec, param, value }: { spec: Spec; param: Param; value: any }) {
  const id = useId();
  switch (param.type) {
    case "number":
      return <Bar spec={spec} param={param} value={value} id={id} />;
    case "color":
      return <Color spec={spec} param={param} value={value} id={id} />;
    case "toggle":
      return (
        <Line label={param.label} htmlFor={id}>
          <Switch id={id} on={value} onChange={(on) => setValue(spec, param.key, on)} />
        </Line>
      );
    case "select":
      if (param.options.length > 4) return <List spec={spec} param={param} value={value} />;
      return (
        <Line label={param.label}>
          <Segmented size="sm" label={param.label} value={value} onChange={(v) => setValue(spec, param.key, v)} options={param.options} />
        </Line>
      );
  }
}

const GROUPS = ["Edge cases", "Spring", "Behavior", "Timing", "Shape", "Money", "Color"] as const;
function groupOf(p: Param): (typeof GROUPS)[number] {
  if (p.key === "case") return "Edge cases";
  if (p.type === "color") return "Color";
  if (p.type !== "number") return "Behavior";
  switch (p.role) {
    case "response": case "damping": return "Spring";
    case "duration": case "stagger": case "speed": return "Timing";
    default: return p.unit === "₹" ? "Money" : p.unit === "s" || p.unit === "ms" ? "Timing" : "Shape";
  }
}

function Presets({ spec }: { spec: Spec }) {
  const values = useGoal(spec);
  const { list, add, remove } = usePresets(spec.id);
  const tuned = useMemo(() => tuning(spec, "tuned"), [spec]);
  const badly = useMemo(() => tuning(spec, "villain"), [spec]);
  const is = (p: Values) => spec.params.every((x) => x.key === "case" || p[x.key] === values[x.key]);
  const known = is(tuned) || is(badly) || list.some((p) => is(p.values));
  return (
    <div role="group" aria-label="Presets" className="flex flex-wrap items-center gap-1.5">
      {/* One track, so the chosen one stands out of it in either theme. */}
      <div className="flex max-w-full flex-wrap items-center gap-0.5 rounded-well bg-fill p-0.5">
        <Chip pressed={is(tuned)} onClick={() => glideTo(spec, tuned)}>Tuned</Chip>
        <Chip pressed={is(badly)} onClick={() => glideTo(spec, badly)}>Badly tuned</Chip>
        {list.map((p) => (
          <div key={p.name} className="flex items-center">
            <Chip pressed={is(p.values)} onClick={() => glideTo(spec, p.values)}>{p.name}</Chip>
            <button type="button" aria-label={`Delete ${p.name}`} onClick={() => remove(p.name)} className="press grid size-8 place-items-center rounded-full text-faint hover:text-ink">
              <Icon d={GLYPH.close} size={13} width={2.2} />
            </button>
          </div>
        ))}
      </div>
      {!known && <Button onClick={() => add(Object.fromEntries(Object.entries(values).filter(([k]) => k !== "case")))}>Save</Button>}
    </div>
  );
}

const HEAD = 52;

export function Properties({ spec, values, folded, onFold, onMeasure, grip }: {
  spec: Spec;
  values: Values;
  folded: boolean;
  onFold: () => void;
  /** How tall the panel would like to be. */
  onMeasure: (h: number) => void;
  /** What makes the panel's handle drag it. Absent on a phone. */
  grip?: { onPointerDown: (e: PointerEvent) => void; onKeyDown: (e: KeyboardEvent) => void; onDoubleClick: () => void };
}) {
  const body = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLElement>(null);
  const [over, setOver] = useState<string | null>(null);
  const goal = useGoal(spec);
  const changed = spec.params.filter((p) => p.key !== "case" && goal[p.key] !== p.tuned).length;

  useEffect(() => {
    const el = body.current!;
    const measure = () => onMeasure(folded ? HEAD : HEAD + el.offsetHeight + (foot.current?.offsetHeight ?? 0));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [folded, spec, onMeasure]);

  const param = spec.params.find((p) => p.key === over);
  const groups = GROUPS.map((g) => [g, spec.params.filter((p) => !p.inCurve && groupOf(p) === g)] as const);
  const springFirst = spec.curve?.kind === "spring";

  return (
    <section aria-label="Properties" className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-1 pl-2 pr-2.5" style={{ height: HEAD }}>
        {grip ? (
          <button type="button" aria-label="Move panel. Arrow keys work too." title="Drag to move, double-click to put back" className="grid size-8 cursor-grab touch-none place-items-center rounded-full text-faint hover:bg-fill hover:text-ink active:cursor-grabbing" {...grip}>
            <Grip />
          </button>
        ) : <span className="w-2" />}
        <h2 className="flex-1 text-copy font-medium">Properties</h2>
        <IconButton label={changed ? "Reset to tuned" : "Already tuned"} disabled={!changed} sound="undo" onClick={() => glideTo(spec, tuning(spec, "tuned"))} className="size-8">
          <Icon d={GLYPH.reset} size={16} width={2} />
        </IconButton>
        {grip && (
          <IconButton label={folded ? "Unfold properties" : "Fold properties"} expanded={!folded} onClick={onFold} className="size-8">
            <Icon d={GLYPH.down} size={17} width={2} className={`transition-transform ${folded ? "" : "rotate-180"}`} />
          </IconButton>
        )}
        {!grip && <IconButton label="Close properties" onClick={() => setUI({ side: null })} className="size-8"><Icon d={GLYPH.close} size={16} width={2} /></IconButton>}
      </header>

      <div className="fade-b min-h-0 flex-1 overflow-y-auto overscroll-contain" inert={folded}>
        <div
          ref={body}
          className="flex flex-col gap-4 px-3 pb-4 pt-0.5"
          onPointerOver={(e) => setOver((e.target as Element).closest<HTMLElement>("[data-param]")?.dataset.param ?? null)}
          onPointerLeave={() => setOver(null)}
          onFocus={(e) => setOver((e.target as Element).closest<HTMLElement>("[data-param]")?.dataset.param ?? null)}
        >
          <Presets spec={spec} />
          {groups.map(([g, params]) => {
            const curve = spec.curve && g === (springFirst ? "Spring" : "Timing");
            if (!params.length && !curve) return null;
            return (
              <div key={g} role="group" aria-label={g}>
                <h3 className="pb-1.5 pl-1 text-note text-faint">{g}</h3>
                <div className="flex flex-col gap-1.5">
                  {curve && <div data-param="curve"><CurveEditor spec={spec} values={values} /></div>}
                  {params.map((p) => <div key={p.key} data-param={p.key}><Control spec={spec} param={p} value={values[p.key]} /></div>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Always three lines tall, so the panel doesn't jump as the note changes. */}
      <footer ref={foot} className="flex h-[calc(3lh+18px)] shrink-0 items-center px-4 text-note leading-snug text-soft" inert={folded}>
        <p className="line-clamp-3">
          {over === "curve"
            ? springFirst ? "Drag the curve. Sideways changes how long it takes, up makes it bouncier." : "Drag the two handles to bend the curve."
            : param?.note ?? <span className="text-faint">{changed ? `${changed === 1 ? "One value has" : `${changed} values have`} moved. Double-click a bar to put it back.` : "Point at a control to see why it’s set the way it is."}</span>}
        </p>
      </footer>
    </section>
  );
}
