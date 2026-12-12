"use client";
import { useRef } from "react";
import { clamp, mixHex, norm } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { HOME, RINGS, ROAD, SIGNAL, words, type PlacedSim } from "../placed";
import { HIGH, keys, Move, pose, Sf, smooth, sprung, useAlone, usePaint, useTouch, WIDE } from "./kit";
import { Streets, trail, type Plan } from "./map";
import { from, type P } from "./road";

/* The streets between you and your order. */

type At = { stage: Stage<PlacedSim> };

/** Ulsoor to Indiranagar, in metres from your door. */
const PLAN: Plan = {
  block: 430, turn: -6, seed: 5,
  ways: [
    { name: "Old Madras Road", kind: "highway", w: 24, line: [[-2700, -180], [-2050, 200], [-1720, 440], [-1502, 595], [-1445, 682], [-1406, 714], [-1352, 736], [-1303, 776], [-1267, 806], [-1060, 1010], [-760, 1240], [-300, 1420], [300, 1520], [1100, 1580]] },
    { name: "Old Airport Road", kind: "highway", w: 24, line: [[-2600, -640], [-1370, -900], [-960, -960], [50, -1010], [1000, -1040]] },
    { name: "CMH Road", w: 18, line: [[-1267, 806], [-1218, 807], [-1169, 806], [-1079, 795], [-885, 775], [-826, 773], [-617, 778], [-577, 781], [-414, 786], [20, 800], [112, 806], [640, 830], [1200, 860]] },
    { name: "100 Feet Road", w: 22, line: [[160, 1560], [112, 806], [96, 420], [86, 168], [68, -360], [50, -1010], [30, -1700]] },
    { name: "80 Feet Road", w: 14, line: [[-885, 775], [-905, 200], [-940, -380], [-960, -960]] },
    { name: "Cambridge Road", w: 13, line: [[-1502, 595], [-1450, 150], [-1405, -350], [-1370, -900]] },
    { name: "Double Road", w: 14, line: [[-1405, -350], [-940, -380], [-500, -375], [68, -360], [900, -340]] },
    { name: "Ulsoor Road", w: 13, line: [[-2050, 200], [-2010, 640], [-1980, 1050], [-2020, 1500], [-1900, 1900]] },
    { name: "Murphy Road", w: 13, line: [[-1612, 960], [-1480, 1420], [-1400, 2000], [-1380, 2600]] },
    { name: "Baiyappanahalli Road", w: 14, line: [[-300, 1420], [-210, 1900], [-120, 2500]] },
    { name: "RK Mutt Road", kind: "street", w: 11, line: [[-1612, 960], [-1624, 684], [-1637, 636], [-1720, 440]] },
    { kind: "street", w: 9, line: [[-1637, 636], [-1616, 630], [-1544, 610], [-1502, 595]] },
    { kind: "street", w: 8, line: [[-1636, 687], [-1624, 684]] },
    { name: "Yogananda Road", kind: "street", w: 11, line: [[-414, 786], [-425, 702], [-458, 523], [-475, 412], [-489, 362], [-506, 326], [-509, 281], [-498, 171], [-492, 55], [-500, -375]] },
    { name: "7th Main Road", kind: "street", w: 11, line: [[-905, 20], [-492, 55], [-482, 61], [-307, 136], [-259, 145], [-107, 153], [-3, 158], [86, 168], [520, 196]] },
    { name: "1st Cross", kind: "street", w: 8, line: [[-3, 158], [-4, 147], [-5, 136], [0, 0], [4, -150], [10, -368]] },
  ],
  lakes: [[[-2600, 1180], [-2580, 960], [-2380, 900], [-2180, 960], [-2070, 1120], [-2110, 1330], [-2300, 1430], [-2490, 1370]]],
  parks: [
    [[24, -44], [66, -42], [72, 78], [26, 74]],
    [[-790, 540], [-640, 550], [-636, 690], [-784, 684]],
    [[-1200, 610], [-1060, 620], [-1050, 730], [-1190, 728]],
    [[220, 300], [390, 310], [380, 440], [214, 428]],
    [[-330, -260], [-180, -252], [-176, -140], [-326, -146]],
    [[-2680, 1260], [-2600, 900], [-2380, 800], [-2060, 930], [-1990, 1150], [-2080, 1400], [-2300, 1520], [-2560, 1450]],
    [[-640, 1500], [-420, 1540], [-430, 1700], [-660, 1680]],
  ],
  names: [
    { at: [-180, 470], text: "Indiranagar", big: true }, { at: [-1830, 900], text: "Ulsoor", big: true }, { at: [-2330, 1160], text: "Ulsoor Lake", water: true },
    { at: [-1180, 380], text: "Jogupalya" }, { at: [-640, 1080], text: "Binnamangala" }, { at: [400, 620], text: "Defence Colony" }, { at: [-560, -700], text: "Domlur" },
  ],
};

/** The road home and the rings round your door, over the buildings. */
function Lines({ stage }: At) {
  const edge = useRef<SVGPathElement>(null), way = useRef<SVGPathElement>(null), rings = useRef<(SVGPathElement | null)[]>([]), tags = useRef<(HTMLSpanElement | null)[]>([]), all = useRef<HTMLDivElement>(null);
  const seen = useRef("");
  usePaint(stage, () => {
    const s = stage.sim, on = s.onMap >= 0;
    if (all.current!.hidden === on) all.current!.hidden = !on;
    if (!on) return;
    const cam = s.camera, { look } = cam;
    const road = s.phase === "delivered" ? "" : trail(cam, ROAD.stretch(s.metres, ROAD.length));
    edge.current!.setAttribute("d", road);
    way.current!.setAttribute("d", road);
    const t = s.t - s.pulsed, lit = t < 1.4 ? 1 - (t / 1.4) ** 2 : 0, now = `${look.e.toFixed(1)} ${look.n.toFixed(1)} ${look.far.toFixed(1)} ${look.up.toFixed(2)} ${lit.toFixed(2)}`;
    if (now === seen.current) return;
    seen.current = now;
    RINGS.forEach((ring, i) => {
      // The back of a big one is behind the camera once it's close.
      const el = rings.current[i]!, tag = tags.current[i]!, o = 1 - smooth((ring / look.far - 0.75) / 0.3), hit = RINGS.length - s.ring === i ? lit : 0;
      el.style.opacity = o.toFixed(3);
      if (o > 0) el.setAttribute("d", trail(cam, Array.from({ length: 73 }, (_, k) => from(HOME, ring, k * 5))));
      el.style.stroke = hit ? mixHex("#ccc6bd", "#0b7a43", hit) : "";
      el.style.strokeWidth = String(1.2 + 2.3 * hit);
      let x = 0, y = 0;
      for (let turn = 58; turn > 4; turn -= 2) {
        [x, y] = cam.point(from(HOME, ring, look.up - turn));
        if (x > 46) break;
      }
      pose(tag, { x, y, o: y > 124 && y < HIGH - s.covered - 20 && x > 20 && x < WIDE - 20 ? o : 0 });
    });
  });
  return (
    <div ref={all} hidden className="pointer-events-none absolute inset-0">
      <svg aria-hidden width={WIDE} height={HIGH} className="absolute inset-0" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {RINGS.map((ring, i) => <path key={ring} ref={(el) => void (rings.current[i] = el)} stroke="#1c1a19" strokeOpacity={0.2} />)}
        <path ref={edge} stroke="#fff" strokeWidth={10} />
        <path ref={way} stroke="#e3231a" strokeWidth={6} />
      </svg>
      {RINGS.map((ring, i) => (
        <span key={ring} ref={(el) => void (tags.current[i] = el)} className="absolute left-0 top-0"><b className="block -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-white/85 px-[6px] pt-px text-[13.5px] font-[630] leading-[18px] text-[#6a6360]">{words(ring)}</b></span>
      ))}
    </div>
  );
}

const SIDE = 92;
/** Ravi, from above, turned to face along the road. */
export function Scooter({ frame, size }: { frame: number; size: number }) {
  return <div aria-hidden style={{ width: size, height: size, background: `url(/shop/rider.webp) ${-(frame % 6) * size}px ${-Math.floor(frame / 6) * size}px / ${size * 6}px ${size * 4}px` }} />;
}

/** Everything standing on it. */
function Pins({ stage }: At) {
  const s = stage.sim, on = s.onMap >= 0;
  const face = useRef<HTMLDivElement>(null), shown = useRef(-1);
  const came = (x: PlacedSim, wait: number) => (motion.reduced ? 1 : sprung(x.t - x.onMap - wait, 0.5, 0.6));
  const at = (x: PlacedSim, p: P) => {
    const [px, py] = x.camera.point(p);
    return { x: px, y: py };
  };
  usePaint(stage, () => {
    if (!face.current) return;
    const x = stage.sim, turn = ROAD.heading(x.metres) - x.look.up, i = ((Math.round(turn / 15) % 24) + 24) % 24;
    if (i === shown.current) return;
    shown.current = i;
    face.current.style.backgroundPosition = `${-(i % 6) * SIDE}px ${-Math.floor(i / 6) * SIDE}px`;
  });
  if (!on) return null;
  const tag = s.tag, lost = s.silence !== null, done = s.phase === "delivered", lights = s.stopped || (s.metres > SIGNAL - 40 && s.metres < SIGNAL + 60);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-clip">
      <Move stage={stage} className="absolute left-0 top-0" to={(x) => ({ ...at(x, ROAD.start), s: came(x, 0.05), o: came(x, 0.05) * 2 })}>
        <span className="absolute -left-[15px] -top-[15px] grid size-[30px] place-items-center rounded-full border-[2.5px] border-white bg-[#e3231a] text-white shadow-[0_2px_6px_rgba(0,0,0,.25)]"><Sf n="fork" size={15} width={2.6} /></span>
      </Move>
      <Move stage={stage} className="absolute left-0 top-0" to={(x) => {
        const u = x.phase === "delivered" && !motion.reduced ? keys(x.t - x.goneAt, 0, [[0.14, 1], [0.5, 0]]) : 0, p = at(x, HOME);
        return { x: p.x, y: p.y - 10 * u, s: 1 + 0.25 * u };
      }}>
        {!motion.reduced && <i className="absolute -left-[34px] -top-[24px] h-[48px] w-[68px] animate-[ping_2.4s_cubic-bezier(0,0,.2,1)_infinite] rounded-[50%] bg-[#0b7a43]/30" />}
        <span className="absolute -left-[22px] -top-[52px] h-[52px] w-[44px] drop-shadow-[0_4px_5px_rgba(0,0,0,.28)]">
          <svg aria-hidden viewBox="0 0 44 52" className="absolute inset-0"><path d="M13 38h18l-9 14Z" fill="#fff" /><circle cx="22" cy="22" r="20.25" fill="#0b7a43" stroke="#fff" strokeWidth="3.5" /></svg>
          <span className="absolute inset-x-0 top-0 grid h-[44px] place-items-center text-white"><Sf key={String(done)} n={done ? "check" : "house"} size={done ? 21 : 20} width={3.4} className="swap-in" /></span>
        </span>
      </Move>
      {lights && (
        <Move stage={stage} className="absolute left-0 top-0" to={(x) => at(x, ROAD.place(SIGNAL))}>
          <span className="fade-in absolute left-[18px] top-[-46px] block h-[46px] w-[16px]">
            <i className="absolute left-[7px] top-[26px] h-[20px] w-[2px] bg-[#3a3f45]" />
            <i className="absolute left-px top-0 grid h-[32px] w-[14px] content-between justify-items-center rounded-[4px] bg-[#22262b] py-[3.5px]">
              {["#ff4b3e", "", "#35d46a"].map((lamp, i) => <b key={i} className="size-[6.5px] rounded-full" style={{ background: i === (s.stopped ? 0 : 2) ? lamp : "rgba(255,255,255,.14)", boxShadow: i === (s.stopped ? 0 : 2) ? `0 0 5px ${lamp}` : undefined }} />)}
            </i>
          </span>
        </Move>
      )}
      <Move stage={stage} className="absolute left-0 top-0" to={(x) => {
        const gone = x.phase === "delivered" ? x.t - x.goneAt : 0, p = at(x, gone ? from(ROAD.place(x.metres), motion.reduced ? 0 : 16 * gone * gone, ROAD.heading(x.metres)) : ROAD.place(x.metres)), b = came(x, 0.15), hit = x.landed < 0 || motion.reduced ? 0 : keys(x.t - x.landed, 0, [[0.1, 1], [0.14, -0.4], [0.3, 0]]);
        return { x: p.x, y: p.y + (x.moving && !motion.reduced ? Math.sin(x.t * 34) * 0.6 : 0), sx: b, sy: b * (1 - 0.16 * hit), o: Math.min(b * 2, 1) * (1 - norm(gone, 0.9, 1.7)) };
      }}>
        <div className={`absolute transition-opacity duration-300 ${lost ? "opacity-50" : ""}`} style={{ left: -SIDE / 2, top: -SIDE * 0.7 }}><div ref={face}><Scooter frame={0} size={SIDE} /></div></div>
        {tag && <span className="absolute left-0 top-0 block"><b className={`absolute bottom-[54px] left-0 block -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-[10px] pt-px text-[15px] font-[720] leading-[27px] tabular-nums shadow-[0_2px_8px_rgba(0,0,0,.22)] ${lost ? "text-[#a85b00]" : "text-[#1c1a19]"}`}>{tag}</b></span>}
      </Move>
    </div>
  );
}

export function OrderMap({ stage }: At) {
  const s = stage.sim, alone = useAlone(), grip = useRef<P>([0, 0]);
  const touch = useTouch(stage, {
    down: (x, y) => (grip.current = stage.sim.camera.ground(x, y)),
    move: (x, y) => stage.sim.onMap >= 0 && stage.sim.pull(grip.current, x, clamp(y, 60, HIGH)),
  });
  return (
    <div
      role="img" aria-label={s.phase === "delivered" ? "Map. Your order’s here" : `Map. Ravi’s ${s.away} from your door, on ${s.street}`}
      className="absolute inset-0 cursor-grab active:cursor-grabbing" style={{ touchAction: alone ? "none" : undefined }} {...(alone ? touch : {})}
    >
      <Streets stage={stage} plan={PLAN} look={(x) => x.look} w={WIDE} h={HIGH} />
      <Lines stage={stage} />
      <Pins stage={stage} />
    </div>
  );
}
