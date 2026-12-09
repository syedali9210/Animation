"use client";
import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { sampleSpring, settleTime } from "@/engine/spring";
import { setValue } from "@/lib/store";
import type { Curve, NumberParam, Spec, Values } from "@/specs/types";

const VW = 320;
const VH = 128;
const num = (spec: Spec, key: string) => spec.params.find((p) => p.key === key) as NumberParam;
const path = (pts: [number, number][]) => "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");

function Head({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex items-baseline justify-between px-3 pt-2.5">
      <h4 className="text-sm font-medium">{title}</h4>
      <p className="font-mono text-note text-live">{children}</p>
    </div>
  );
}

/** A 0 to 1 spring over time. Drag sideways for response, up and down for damping. */
function SpringPlot({ spec, curve, values }: { spec: Spec; curve: Extract<Curve, { kind: "spring" }>; values: Values }) {
  const r = num(spec, curve.response), z = num(spec, curve.damping);
  const response = values[r.key], fraction = values[z.key];
  const drag = useRef<{ x: number; y: number; r: number; z: number } | null>(null);

  const settle = useMemo(() => settleTime(response, fraction), [response, fraction]);
  const horizon = [0.6, 1.2, 2.4, 4.8].find((h) => settle < h) ?? 6;
  const line = (a: number, b: number) =>
    path(sampleSpring(a, b, horizon).map((v, i, all) => [(i / (all.length - 1)) * VW, VH - 16 - v * 74]));
  const mine = useMemo(() => line(response, fraction), [response, fraction, horizon]);
  const reference = useMemo(() => line(r.tuned, z.tuned), [spec, horizon]);
  const changed = response !== r.tuned || fraction !== z.tuned;

  const end = () => (drag.current = null);
  return (
    <div className="overflow-hidden rounded-[14px] bg-bg/50">
      <Head title={curve.title}>{`settles in ${settle.toFixed(2)} s`}</Head>
      <svg
        viewBox={`0 0 ${VW} ${VH}`}
        role="img"
        aria-label={`${curve.title}: settles in ${settle.toFixed(2)} seconds`}
        className="block w-full cursor-move touch-none select-none"
        onPointerDown={(e: PointerEvent<SVGSVGElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, r: response, z: fraction };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setValue(spec, r.key, d.r + ((e.clientX - d.x) / 320) * 0.8);
          setValue(spec, z.key, d.z + ((e.clientY - d.y) / 150) * 0.8);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <path d={`M0 ${VH - 90}H${VW}`} className="stroke-lifted" strokeDasharray="3 5" />
        <path d={`M0 ${VH - 16}H${VW}`} className="stroke-lifted" />
        {changed && <path d={reference} className="fill-none stroke-faint" strokeWidth={1.5} strokeDasharray="2 4" />}
        <path d={mine} className="fill-none stroke-live" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
        <text x={VW - 12} y={VH - 3} textAnchor="end" className="fill-faint font-mono text-xs">{horizon} s</text>
      </svg>
    </div>
  );
}

/** A timing curve with two handles. */
function BezierPlot({ spec, curve, values }: { spec: Spec; curve: Extract<Curve, { kind: "bezier" }>; values: Values }) {
  const S = 136, X0 = 92, Y0 = 26, TALL = 188;
  const svg = useRef<SVGSVGElement>(null);
  const held = useRef<0 | 1 | null>(null);
  const [x1, y1, x2, y2] = curve.keys.map((k) => values[k] as number);
  const px = (x: number) => X0 + x * S;
  const py = (y: number) => Y0 + (1 - y) * S;
  const handles = [{ x: x1, y: y1, name: "First handle" }, { x: x2, y: y2, name: "Second handle" }];
  const set = (i: 0 | 1, x: number, y: number) => {
    setValue(spec, curve.keys[i * 2], x);
    setValue(spec, curve.keys[i * 2 + 1], Math.min(1.2, Math.max(-0.2, y)));
  };
  const fromEvent = (e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    const k = VW / b.width;
    return [((e.clientX - b.left) * k - X0) / S, 1 - ((e.clientY - b.top) * k - Y0) / S] as const;
  };
  const key = (i: 0 | 1) => (e: KeyboardEvent) => {
    const d = e.shiftKey ? 0.1 : 0.02;
    const by = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (!by) return;
    e.preventDefault();
    set(i, handles[i].x + by[0], handles[i].y + by[1]);
  };
  const end = () => (held.current = null);
  const time = values[curve.duration];
  return (
    <div className="overflow-hidden rounded-[14px] bg-bg/50">
      <Head title={curve.title}>{`${+time.toFixed(2)} ${curve.unit}`}</Head>
      <svg
        ref={svg}
        viewBox={`0 0 ${VW} ${TALL}`}
        className="block w-full touch-none select-none"
        onPointerDown={(e) => {
          const [x, y] = fromEvent(e);
          const d = handles.map((h) => Math.hypot(h.x - x, h.y - y));
          const i = d[0] < d[1] ? 0 : 1;
          if (d[i] > 0.25) return;
          held.current = i;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => held.current !== null && set(held.current, ...fromEvent(e))}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <rect x={X0} y={Y0} width={S} height={S} className="fill-none stroke-lifted" />
        <path d={`M${px(0)} ${py(0)}L${px(1)} ${py(1)}`} className="stroke-lifted" strokeDasharray="3 5" />
        <path d={`M${px(0)} ${py(0)}L${px(x1)} ${py(y1)}M${px(1)} ${py(1)}L${px(x2)} ${py(y2)}`} className="stroke-faint" />
        <path
          d={`M${px(0)} ${py(0)}C${px(x1)} ${py(y1)} ${px(x2)} ${py(y2)} ${px(1)} ${py(1)}`}
          className="fill-none stroke-live" strokeWidth={2.5} strokeLinecap="round"
        />
        {handles.map((h, i) => (
          <circle
            key={h.name}
            cx={px(h.x)}
            cy={py(h.y)}
            r={8}
            tabIndex={0}
            role="slider"
            aria-label={h.name}
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={h.x}
            aria-valuetext={`x ${h.x.toFixed(2)}, y ${h.y.toFixed(2)}`}
            onKeyDown={key(i as 0 | 1)}
            className="cursor-grab fill-ink stroke-bg"
            strokeWidth={3}
          />
        ))}
      </svg>
      <p className="px-3 pb-3 font-mono text-note text-faint">cubic-bezier({[x1, y1, x2, y2].map((n) => +n.toFixed(2)).join(", ")})</p>
    </div>
  );
}

export function CurveEditor({ spec, values }: { spec: Spec; values: Values }) {
  if (!spec.curve) return null;
  return spec.curve.kind === "spring"
    ? <SpringPlot spec={spec} curve={spec.curve} values={values} />
    : <BezierPlot spec={spec} curve={spec.curve} values={values} />;
}
