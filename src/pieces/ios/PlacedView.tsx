"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { clamp, norm } from "@/engine/math";
import { motion } from "@/engine/spring";
import type { Stage } from "@/engine/stage";
import { flight, type ShopSim } from "../shop";
import { HEART, MOST, ROAD, SWAP, TICK, WINDOW, type PlacedSim } from "../placed";
import { HIGH, IPhone, keys, mix, Move, Pic, placed, pose, rupees, Scroller, Sf, Shows, smooth, Swap, Tap, useAlone, usePaint, useRev, WIDE, type Glyph } from "./kit";
import { SIGNS } from "./letters";
import { ANEK, dish, INK } from "./menu";
import { OrderMap, Scooter } from "./OrderMap";
import { Rays } from "./ShopBanner";
import { Add, Mark, now } from "./shopkit";
import { dice, Rain, Sketch, Slab } from "./signs";

type At = { stage: Stage<PlacedSim> };
/** The stepper only asks for what a bag and a shop both know. */
const asShop = (stage: Stage<PlacedSim>) => stage as unknown as Stage<ShopSim>;

const MAIN = "h-[54px] w-full rounded-[17px] bg-[#e3231a] text-[19px] font-[720] text-white", OTHER = "h-[54px] w-full rounded-[17px] bg-[#f6f3f1] text-[19px] font-[720]";
const Rule = () => <div className="h-px bg-[#ece6e3]" />;

/* ----------------------------------------------------------------- the bag */

function Row({ stage, id }: At & { id: string }) {
  const s = stage.sim, d = dish(id), n = s.count(id), most = n >= MOST, ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="fade-in flex items-center gap-[12px] px-[20px] py-[8px]">
      <Pic id={`${id}-photo`} soon className="size-[60px] rounded-[14px] object-cover" />
      <div className="min-w-0 flex-1">
        <h4 className="text-[17.5px] font-[630] leading-[19px]">{d.name}</h4>
        <p className="flex items-center gap-[5px] pt-px text-[15px]"><Mark veg={d.veg} size={12} /><span className={`truncate ${most ? "font-[530] text-[#d61d15]" : "font-[430] text-[#6a6360]"}`}>{most ? `${MOST} is the most` : d.note}</span></p>
      </div>
      <Add now={now(asShop(stage), id)} from={() => ref.current!} />
      <b className="min-w-[56px] text-right text-[17.5px] font-[720] tabular-nums"><Swap>{rupees(s.price(id) * Math.max(n, 1))}</Swap></b>
    </div>
  );
}

function Pair({ stage, id }: At & { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="w-[112px] shrink-0">
      <div ref={ref} className="relative size-[112px] overflow-hidden rounded-[18px] bg-[#f6f3f1]">
        <Pic id={`${id}-photo`} soon className="size-full object-cover" />
        <span className="absolute bottom-[7px] right-[7px]"><Add now={now(asShop(stage), id)} from={() => ref.current!} /></span>
      </div>
      <h4 className="truncate pt-[8px] text-[16px] font-[630] leading-[18px]">{dish(id).name}</h4>
      <p className="text-[16px] font-[530] leading-[18px] tabular-nums text-[#6a6360]">{rupees(dish(id).price)}</p>
    </div>
  );
}

function Cost({ name, amount, struck, good, total }: { name: string; amount: string; struck?: string; good?: boolean; total?: boolean }) {
  return (
    <p className={`flex items-baseline gap-[6px] tabular-nums ${total ? "pt-[3px] text-[20px] font-[720]" : "text-[17.5px] font-[530]"}`}>
      <span className={`flex-1 ${total ? "" : "text-[#6a6360]"}`}>{name}</span>
      {struck && <s className="text-[#6a6360]">{struck}</s>}
      <span className={good ? "text-[#0b8040]" : ""}><Swap>{amount}</Swap></span>
    </p>
  );
}
const dishes = (n: number) => `${n} ${n === 1 ? "dish" : "dishes"}`;

function Bag({ stage }: At) {
  const s = stage.sim;
  return (
    <div className="absolute inset-0 bg-white" inert={!s.is("bag", "stuck")}>
      <Scroller stage={stage} read={(x: PlacedSim) => x.scroll} className="absolute inset-0" page="pb-[210px] pt-[70px]">
        <h3 className="px-[20px] pb-[6px] text-[34px] font-[800] leading-[42px]">Your bag</h3>
        {!s.many ? (
          <div className="fade-in grid justify-items-center px-[20px] pt-[96px] text-center">
            <div aria-hidden className="flex items-center pb-[18px]">
              {["samosa", "biryani", "gulab"].map((id, i) => <Pic key={id} id={id} soon className={`opacity-60 saturate-[.15] ${i === 1 ? "relative z-10 -mx-[20px] w-[128px]" : "w-[92px]"}`} />)}
            </div>
            <h4 className="text-[24px] font-[720] leading-[28px]">{s.out ? "Nothing in it now" : "Nothing in it yet"}</h4>
            <p className="text-[17px] font-[430] text-[#6a6360]">Go on, there’s biryani on the stove</p>
            {s.out && <Tap stage={stage} onTap={() => s.add(s.out!)} className="mt-[24px] h-[54px] rounded-[17px] bg-[#f6f3f1] px-[24px] text-[19px] font-[720]">{`Put the ${dish(s.out).name.toLowerCase()} back`}</Tap>}
          </div>
        ) : (
          <>
            {s.lines.map((l) => <Row key={l.id} stage={stage} id={l.id} />)}
            {s.pairs.length > 0 && (
              <section className="grid grid-cols-1 gap-[10px] pt-[14px]">
                <h4 className="px-[20px] text-[20px] font-[720]">Goes well with it</h4>
                <Scroller stage={stage} read={(x: PlacedSim) => x.row("pairs")} across page="gap-[12px] px-[20px]">{s.pairs.map((id) => <Pair key={id} stage={stage} id={id} />)}</Scroller>
              </section>
            )}
            {!s.coupon && (
              <div className="px-[20px] pt-[22px]">
                <Tap stage={stage} onTap={() => s.use()} className="flex h-[66px] w-full items-center gap-[12px] rounded-[18px] bg-[#fff1ed] px-[14px] text-left">
                  <span className="relative grid size-[30px] place-items-center text-[#e3231a]"><Sf n="seal" size={34} className="absolute" /><b className="relative text-[15px] font-[800] text-white">%</b></span>
                  <span className="flex-1">
                    <b className="block text-[17.5px] font-[720] leading-[19px] tabular-nums">{rupees(Math.min(Math.floor(s.items / 2), 100))} off with CHASKA50</b>
                    <span className="block text-[15px] font-[530] leading-[17px] text-[#6a6360]">50% off, up to ₹100</span>
                  </span>
                  <span className="text-[17px] font-[800] text-[#d61d15]">Use</span>
                </Tap>
              </div>
            )}
            <div className="grid gap-[3px] px-[20px] pt-[22px]">
              <Cost name={dishes(s.many)} amount={rupees(s.items)} />
              {s.off > 0 && <Cost name="CHASKA50" amount={`−${rupees(s.off)}`} good />}
              <Cost name="Delivery" amount={s.delivery ? rupees(s.delivery) : "Free"} struck={s.delivery ? undefined : "₹25"} good={!s.delivery} />
              <Cost name="To pay at the door" amount={rupees(s.due)} total />
              {s.saved > 0 && <p className="mt-[10px] flex h-[46px] items-center gap-[10px] rounded-[14px] bg-[#e7f5ec] px-[14px] text-[17px] font-[630] tabular-nums text-[#0b8040]"><Sf n="tag" size={19} />You’re saving <Swap>{rupees(s.saved)}</Swap> on this</p>}
            </div>
          </>
        )}
      </Scroller>
      {s.many > 0 && <Panel stage={stage} />}
    </div>
  );
}

const spinner = <svg aria-hidden viewBox="0 0 24 24" width={26} height={26} className="fade-in animate-spin motion-reduce:animate-none" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round"><path d="M12 1.8a10.2 10.2 0 1 1-9.9 7.8" /></svg>;

/** Where it's going, and the button. The button's what the whole celebration comes out of. */
function Panel({ stage }: At) {
  const s = stage.sim, asking = s.past("placing");
  const [icon, title, detail, ink]: [Glyph, string, string, string] =
    s.phase === "stuck" ? ["alert", "It didn’t go through", "Nothing was ordered, so nothing to pay", "#d61d15"]
      : s.phase === "checking" ? ["nowifi", "Checking if it went through", "Your signal dropped, so don’t order it again", "#a85b00"]
        : s.cancelled ? ["undo", "Cancelled, and nothing to pay", "Everything’s still in your bag", "#6a6360"]
          : ["house", s.promise, "1st Cross, Indiranagar", INK];
  return (
    <div className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-[20px] pb-[34px] pt-[14px] shadow-[0_-4px_20px_rgba(0,0,0,.12)]">
      <div key={title} role="status" className="fade-in flex h-[46px] items-center gap-[12px]">
        <span className="grid w-[26px] place-items-center" style={{ color: ink }}><Sf n={icon} size={23} width={2.4} /></span>
        <span>
          <b className="block text-[18.5px] font-[720] leading-[20px] tabular-nums">{title}</b>
          <span className="block text-[16px] font-[430] leading-[18px] text-[#6a6360]">{detail}</span>
        </span>
      </div>
      <div key={s.failed} className={`mt-[12px] grid h-[58px] place-items-center ${s.phase === "stuck" ? "shake" : ""}`}>
        <Tap
          stage={stage} onTap={() => s.place()} disabled={asking} label={asking ? "Placing your order" : undefined}
          className={`grid h-[58px] place-items-center overflow-hidden bg-[#0b7a43] text-[20px] font-[720] tabular-nums text-white transition-[width,border-radius,transform]! duration-300! ease-[cubic-bezier(.3,1.1,.4,1)]! motion-reduce:transition-none! ${asking ? "w-[58px] rounded-[29px]" : "w-[362px] rounded-[18px]"}`}
        >
          {asking ? spinner : <span className="fade-in whitespace-nowrap">{s.phase === "stuck" ? "Try again" : `Place order, ${rupees(s.due)}`}</span>}
        </Tap>
      </div>
    </div>
  );
}

/* --------------------------------------------------------- the celebration */

const MANY = 160;
/** The same line, as evenly spaced points. Corners stay sharp. */
function spread(line: readonly (readonly [number, number])[]) {
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const all = along[along.length - 1];
  let i = 0;
  return Array.from({ length: MANY }, (_, n) => {
    const d = (all * n) / (MANY - 1);
    while (i < line.length - 2 && along[i + 1] < d) i++;
    const t = (d - along[i]) / Math.max(along[i + 1] - along[i], 0.001);
    return [mix(line[i][0], line[i + 1][0], t), mix(line[i][1], line[i + 1][1], t)] as const;
  });
}
/** From the top of the long stroke back to the start of the short one, which is the way Ravi will come. */
const TICKED = spread([[HEART[0] + 90, TICK - 59], [HEART[0] - 23, TICK + 69], [HEART[0] - 80, TICK + 14]]);

function Wall({ stage }: At) {
  const el = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const s = stage.sim, [x, y] = s.heart;
    el.current!.style.clipPath = `circle(${Math.max(s.flood.x, 0).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
  });
  return <div ref={el} aria-hidden className="pointer-events-none absolute inset-0 overflow-clip bg-[#0b7a43]"><Rays stage={stage} color="#128a4e" x={HEART[0]} y={TICK} reach={800} /></div>;
}

function Tick({ stage }: At) {
  return (
    <Sketch
      stage={stage} w={WIDE} h={HIGH} most={900} className="left-0 top-0"
      now={(s) => s.wall && s.drawn.x > 0.001 && `${s.drawn.x.toFixed(3)} ${s.road.x.toFixed(4)} ${s.punch < 0 ? 0 : Math.min(s.t - s.punch, 1).toFixed(3)}`}
      draw={(g, s) => {
        const t = s.road.x, thin = smooth(t * 1.5), deep = clamp(1 - t * 4, 0, 1), k = s.punch < 0 || motion.reduced ? 1 : keys(s.t - s.punch, 1, [[0.1, 1.16], [0.55, 1]]);
        const way = t > 0 ? spread(ROAD.points.map((p) => s.camera.point(p))) : TICKED, line = new Path2D();
        for (let i = Math.floor((1 - s.drawn.x) * (MANY - 1)); i < MANY; i++) line.lineTo(mix(TICKED[i][0], way[i][0], t), mix(TICKED[i][1], way[i][1], t));
        g.translate(HEART[0], TICK);
        g.scale(k, k);
        g.translate(-HEART[0], -TICK);
        g.lineCap = g.lineJoin = "round";
        g.lineWidth = 34;
        g.strokeStyle = "#053a20";
        g.globalAlpha = deep;
        if (deep) for (let i = 1; i < 9; i++) {
          g.save();
          g.translate(0.65 * i, 1.05 * i);
          g.stroke(line);
          g.restore();
        }
        g.globalAlpha = 1;
        g.lineWidth = mix(34, 10, thin);
        g.strokeStyle = "#fff";
        g.stroke(line);
        if (t <= 0.02) return;
        g.lineWidth = 6 * thin;
        g.strokeStyle = "#e3231a";
        g.stroke(line);
      }}
    />
  );
}

const pictures = new Map<string, HTMLImageElement>();
/** Fetched before it's needed, so the burst doesn't stutter. */
function picture(id: string) {
  let img = pictures.get(id);
  if (!img) {
    pictures.set(id, (img = new Image()));
    img.src = `/shop/${id}.webp`;
  }
  return img;
}

/** What you ordered, thrown in the air. Small ones go up behind the tick, big ones in front of it. */
function Feast({ stage, front }: At & { front: boolean }) {
  return (
    <Sketch
      stage={stage} w={WIDE} h={HIGH} most={800} className="left-0 top-0"
      now={(s) => s.burst > 0 && s.t - s.burst < 3 && !motion.reduced && (s.t - s.burst).toFixed(3)}
      draw={(g, s) => {
        const t = s.t - s.burst;
        if (!front) for (let i = 0; i < 56; i++) {
          const a = dice(i, 41), b = dice(i, 42), c = dice(i, 43), angle = -Math.PI * (-0.08 + 1.16 * a), drag = (1 - Math.exp(-2.4 * t)) / 2.4, v = (320 + 860 * b) * drag;
          g.save();
          // Paper slows down in the air, then drifts.
          g.translate(HEART[0] + Math.cos(angle) * v + Math.sin(t * 5 + a * 9) * 8, TICK + Math.sin(angle) * v + 165 * t * t);
          g.rotate(a * 6 + t * (b - 0.5) * 12);
          g.scale(1, Math.cos(t * (6 + 8 * c) + a * 6));
          g.globalAlpha = clamp((3 - t) * 2, 0, 1);
          g.fillStyle = ["#ffd42a", "#fff", "#e3231a", "#ff8a1f"][i % 4];
          g.fillRect(-4.5, -6.5, 9, 13);
          g.restore();
        }
        if (s.feast.length) for (let i = 0; i < 24; i++) {
          const a = dice(i, 31), b = dice(i, 32), c = dice(i, 33), u = t - 0.14 * c, img = picture(s.feast[i % s.feast.length]);
          if ((i % 3 === 0) !== front || u <= 0 || !img.naturalWidth) continue;
          // Spread evenly from side to side, however many there are.
          const side = ((i * 0.618) % 1) * 2 - 1, x = HEART[0] + side * (34 + 205 * u), y = TICK - (960 + 360 * b) * u + 750 * u * u, size = (front ? 110 + 38 * c : 64 + 22 * c) * Math.min(1, 0.3 + u * 5);
          if (y > HIGH + 90) continue;
          const k = size / Math.max(img.naturalWidth, img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
          g.save();
          g.translate(x, y);
          g.rotate((a - 0.5) * 1.2 + (b - 0.5) * 6 * u);
          g.drawImage(img, -w / 2, -h / 2, w, h);
          g.restore();
        }
      }}
    />
  );
}

const SIGN = SIGNS.placed;
function Placed({ stage }: At) {
  const s = stage.sim;
  return (
    <Move stage={stage} className="pointer-events-none absolute inset-0" to={(x) => {
      const u = x.isSigned ? 0 : norm(x.t - x.signed, 0, 0.16);
      return { y: 24 * u, o: 1 - u };
    }}>
      <Slab
        stage={stage} sign={SIGN} time={(x) => (x.isSigned ? x.t - x.signed : 1.5)} style={{ left: HEART[0] - SIGN.w / 2 - 30, top: TICK + 84 }}
        look={{ faces: ["#ffd42a", "#ffffff"], edge: "#053a20", near: "#053a20", far: "#0a6b3a", drop: 120, depth: 0.22 }}
      />
      <Move stage={stage} role="status" className="absolute inset-x-0 text-center text-white" style={{ top: TICK + 104 + SIGN.h + 62 }} to={(x) => {
        const u = x.isSigned ? norm(x.t - x.signed, 0.4, 0.7) : 1;
        return { y: 10 * (1 - smooth(u)), o: u };
      }}>
        <p className="text-[27px] font-[800] leading-[30px] tabular-nums"><span className="sr-only">Order placed. </span>{s.promise}</p>
        <p className="text-[17.5px] font-[530] opacity-85">1st Cross, Indiranagar</p>
      </Move>
    </Move>
  );
}

/* --------------------------------------------------------------- the sheet */

function Countdown({ stage }: At) {
  const ring = useRef<SVGCircleElement>(null), s = stage.sim, left = Math.max(Math.ceil(s.left), 0);
  usePaint(stage, () => ring.current!.setAttribute("stroke-dashoffset", (1 - clamp(stage.sim.left / WINDOW, 0, 1)).toFixed(3)));
  return (
    <span role="timer" aria-label={`${left} seconds left`} className="flex items-center gap-[7px] text-[17px] font-[630] tabular-nums">
      <svg aria-hidden width={19} height={19} viewBox="0 0 19 19" className="-rotate-90" fill="none" strokeWidth={3}><circle cx={9.5} cy={9.5} r={8} stroke="#ece6e3" /><circle ref={ring} cx={9.5} cy={9.5} r={8} stroke="#d61d15" strokeLinecap="round" pathLength={1} strokeDasharray="1 2" /></svg>
      0:{String(left).padStart(2, "0")}
    </span>
  );
}

function Extra({ stage, id }: At & { id: string }) {
  const s = stage.sim, d = dish(id), n = s.count(id), ref = useRef<HTMLSpanElement>(null);
  return (
    <Tap stage={stage} onTap={() => s.addExtra(id, placed(ref.current!))} label={`Add ${d.name}, ${rupees(d.price)}`} className="flex h-[74px] shrink-0 items-center gap-[10px] rounded-[18px] bg-[#f6f3f1] pl-[7px] pr-[12px] text-left">
      <span ref={ref} className="block size-[60px]"><Pic id={`${id}-photo`} soon className="size-[60px] rounded-[13px] object-cover" /></span>
      <span className="text-[16px] leading-[18px]"><b className="block font-[630]">{d.name}</b><span className="font-[530] tabular-nums text-[#6a6360]">{rupees(d.price)}</span></span>
      <span key={n} className={`ml-[2px] grid size-[32px] place-items-center rounded-full text-[16px] font-[720] tabular-nums ${n ? "swap-in bg-[#e3231a] text-white" : "bg-white text-[#d61d15]"}`}>{n || <Sf n="plus" size={15} width={3.4} />}</span>
    </Tap>
  );
}

function Bell({ stage }: At) {
  const s = stage.sim, on = s.quiet, alone = useAlone();
  return (
    <button
      type="button" data-sound="none" role="switch" aria-checked={on} tabIndex={alone ? undefined : -1} onClick={() => { stage.takeOver(); s.touched(); s.hush(); }}
      className="piece-focus flex min-h-[58px] w-full items-center gap-[12px] rounded-[12px] text-left"
    >
      <span className={`grid w-[26px] place-items-center ${on ? "" : "text-[#6a6360]"}`}><Sf key={String(on)} n={on ? "bellOff" : "bellOn"} size={21} width={2.3} className="swap-in" /></span>
      <span className="flex-1">
        <span className="block text-[17.5px] font-[530] leading-[20px]">Don’t ring the bell</span>
        {on && <span className="fade-in block text-[15px] font-[430] leading-[17px] text-[#6a6360]">Ravi will message you instead</span>}
      </span>
      <span className={`relative h-[31px] w-[51px] rounded-full transition-colors duration-200 ${on ? "bg-[#0b7a43]" : "bg-[#e5dfdb]"}`}><i className={`absolute left-[2px] top-[2px] size-[27px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.2)] transition-transform duration-250 ease-[cubic-bezier(.3,1.2,.5,1)] ${on ? "translate-x-[20px]" : ""}`} /></span>
    </button>
  );
}

function Packing({ stage }: At) {
  const s = stage.sim, gone = s.missing;
  return (
    <>
      <div className="pb-[16px]">
        {gone ? (
          <div className="fade-in grid gap-[14px]">
            <div className="flex items-center gap-[12px]">
              <Pic id={`${gone}-photo`} soon className="size-[56px] rounded-[13px] object-cover opacity-55 grayscale" />
              <div><h4 className="text-[19px] font-[720] leading-[21px]">{dish(gone).name} just ran out</h4><p className="text-[16px] font-[430] leading-[18px] text-[#6a6360]">Want a {dish(SWAP).name.toLowerCase()} instead, for {rupees(dish(SWAP).price)}?</p></div>
            </div>
            <div className="flex gap-[10px]">
              <Tap stage={stage} onTap={() => s.takeSwap()} className={MAIN}>Yes, swap it</Tap>
              <Tap stage={stage} onTap={() => s.leaveOut()} className={`${OTHER} tabular-nums`}>Take {rupees(s.price(gone) * s.count(gone))} off</Tap>
            </div>
          </div>
        ) : (
          <div className="fade-in grid grid-cols-1 gap-[10px]">
            <div className="flex items-center justify-between"><h4 className="text-[20px] font-[720]">Add to this order</h4><Countdown stage={stage} /></div>
            <Scroller stage={stage} read={(x: PlacedSim) => x.row("extras")} across className="-mx-[20px]" page="gap-[10px] px-[20px]">{s.extras.map((id) => <Extra key={id} stage={stage} id={id} />)}</Scroller>
          </div>
        )}
      </div>
      <Rule />
      <div className="flex h-[62px] items-center gap-[12px] tabular-nums">
        <span aria-hidden className="flex pl-[16px]">{s.lines.slice(0, 4).map((l) => <Pic key={l.id} id={`${l.id}-photo`} soon className="drop-in -ml-[16px] size-[38px] rounded-full border-2 border-white object-cover" />)}</span>
        <span className="flex-1 text-[17.5px] font-[530]"><Swap>{dishes(s.many)}</Swap></span>
        <span className="text-right"><b className="block text-[18.5px] font-[720] leading-[20px]"><Swap>{rupees(s.due)}</Swap></b><span className="block text-[14px] font-[430] leading-[15px] text-[#6a6360]">to pay at the door</span></span>
      </div>
      <Rule />
      <Bell stage={stage} />
      <Rule />
      <Tap stage={stage} onTap={() => s.ask(true)} className="h-[52px] w-full rounded-[12px] text-[17.5px] font-[630] text-[#6a6360]">Cancel order</Tap>
    </>
  );
}

const round = "grid size-[46px] place-items-center rounded-full transition-colors duration-200";
function Riding({ stage }: At) {
  const s = stage.sim;
  return (
    <>
      <div className="flex items-center gap-[10px] pb-[14px]">
        <span aria-hidden className="relative size-[52px] overflow-hidden rounded-full bg-[#ffd42a]"><span className="absolute left-[-19px] top-[-4px]"><Scooter frame={8} size={96} /></span></span>
        <span className="min-w-0 flex-1">
          <b className="block text-[18px] font-[720] leading-[20px]"><Swap>{s.calling ? "Calling Ravi" : "Ravi Kumar"}</Swap></b>
          <span className="block truncate text-[15px] font-[430] leading-[18px] tracking-[-.01em] text-[#6a6360]">{s.calling ? "Your number stays hidden" : s.said ? `You said: ${s.said}` : "White Activa, KA 03 HK 4471"}</span>
        </span>
        {!s.calling && <Tap stage={stage} onTap={() => s.message(!s.saying)} label="Message Ravi" aria-haspopup="menu" aria-expanded={s.saying} className={`${round} drop-in bg-[#f6f3f1]`}><Sf n="message" size={21} /></Tap>}
        <Tap stage={stage} onTap={() => s.call()} label={s.calling ? "Hang up" : "Call Ravi"} className={`${round} ${s.calling ? "bg-[#e3231a] text-white" : "bg-[#f6f3f1]"}`}><Sf n="phone" size={20} className={`transition-transform duration-300 ${s.calling ? "rotate-[135deg]" : ""}`} /></Tap>
      </div>
      <Rule />
      {s.phase === "gate" ? (
        <Tap stage={stage} onTap={() => s.comeDown()} disabled={s.coming} className={`fade-in mt-[14px] flex items-center justify-center gap-[8px] ${s.coming ? OTHER : MAIN}`}>{s.coming && <Sf n="check" size={22} width={3} className="swap-in" />}<Swap>{s.coming ? "Ravi knows you’re coming" : "I’m coming down"}</Swap></Tap>
      ) : <Bell stage={stage} />}
    </>
  );
}

const WRONG = ["Cold", "Late", "Spilled", "Something’s missing", "Not tasty"];
function Rating({ stage }: At) {
  const s = stage.sim, n = s.stars;
  const ask = !n ? "How was it?" : n < 3 ? (s.wrong.length ? "We’ll write to you about a refund" : "Sorry. What went wrong?") : n === 3 ? "What would make it a five?" : "The kitchen will be glad to hear it";
  return (
    <>
      <p role="status" className="text-[18px] font-[630]"><Swap>{ask}</Swap></p>
      <div className="-mx-[6px] flex gap-[4px]">
        {[1, 2, 3, 4, 5].map((i) => (
          <Tap key={i} stage={stage} onTap={() => s.rate(i)} label={`${i} ${i === 1 ? "star" : "stars"}`} aria-pressed={i === n} className="grid h-[56px] flex-1 place-items-center rounded-[14px]">
            <Sf key={String(i <= n)} n="star" size={36} className={i <= n ? "drop-in text-[#ffb81c]" : "fill-none stroke-[#6a6360]/75 stroke-[1.7]"} />
          </Tap>
        ))}
      </div>
      {n > 0 && n < 4 && (
        <div className="fade-in flex flex-wrap gap-[8px] pt-[6px]">
          {WRONG.map((word) => {
            const on = s.wrong.includes(word);
            return <Tap key={word} stage={stage} onTap={() => s.complain(word)} aria-pressed={on} className={`h-[42px] rounded-full px-[14px] text-[16.5px] font-[630] transition-colors! duration-150! ${on ? "bg-[#e3231a] text-white" : "bg-[#f6f3f1]"}`}>{word}</Tap>;
          })}
        </div>
      )}
      <Tap stage={stage} onTap={() => s.clean()} className={`mt-[16px] ${n ? MAIN : OTHER}`}>{n ? "Done" : "Not now"}</Tap>
    </>
  );
}

const LINES = ["Call me when you’re here", "Leave it with security", "The gate’s on the left"];
/** Where your order's got to, and what you can still do about it. */
function Sheet({ stage }: At) {
  const s = stage.sim, all = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null);
  usePaint(stage, () => {
    const { sheet, tall } = stage.sim;
    box.current!.style.height = `${tall.x.toFixed(1)}px`;
    pose(all.current, { y: (1 - sheet.x) * (tall.x + 60) });
  });
  const icon: Glyph | null = s.phase === "packing" ? (s.missing ? "alert" : s.raining ? "rain" : "pan") : s.phase !== "riding" ? null : s.silence !== null ? "nowifi" : s.raining ? "rain" : null;
  const ink = s.worrying ? "text-[#a85b00]" : "text-[#6a6360]";
  return (
    <div ref={all} className="absolute inset-x-0 bottom-0" inert={!s.sheet.target}>
      {s.saying && (
        <div className="fade-in absolute bottom-[calc(100%-92px)] right-[78px] z-10 w-[236px] overflow-hidden rounded-[18px] bg-white shadow-[0_8px_32px_rgba(0,0,0,.22)]">
          {LINES.map((line, i) => <Tap key={line} stage={stage} onTap={() => s.say(line)} className={`block h-[46px] w-full px-[16px] text-left text-[17px] font-[530] ${i ? "border-t border-[#ece6e3]" : ""}`}>{line}</Tap>)}
        </div>
      )}
      <div ref={box} className="relative overflow-clip rounded-t-[28px] bg-white shadow-[0_-4px_24px_rgba(0,0,0,.16)]">
        <div data-inside className="px-[20px] pb-[28px] pt-[20px]">
          <h3 className="text-[31px] font-[800] leading-[35px] tabular-nums"><Swap>{s.headline}</Swap></h3>
          <p role="status" className={`flex items-center gap-[6px] text-[17.5px] font-[530] leading-[21px] tabular-nums ${ink}`}>
            {icon && <Sf key={icon} n={icon} size={18} width={2.4} className={`swap-in ${s.worrying ? "" : "text-[#d61d15]"}`} />}{s.doing}
          </p>
          <div key={s.phase === "packing" ? "packing" : s.phase === "delivered" ? "delivered" : "riding"} className="fade-in pt-[18px]">
            {s.phase === "delivered" ? <Rating stage={stage} /> : s.past("riding") ? <Riding stage={stage} /> : <Packing stage={stage} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Sure({ stage }: At) {
  const s = stage.sim;
  return (
    <Shows when={s.asking} className="absolute inset-0 z-30">
      <button type="button" data-sound="none" tabIndex={-1} aria-label="Keep the order" onClick={() => { stage.takeOver(); s.ask(false); }} className="absolute inset-0 bg-black/40" />
      <div role="alertdialog" aria-label="Cancel this order?" className="absolute inset-x-[8px] bottom-[8px] grid gap-[10px] rounded-[34px] bg-white p-[20px] text-center">
        <div className="pb-[6px] pt-[4px]"><h4 className="text-[22px] font-[720] leading-[26px]">Cancel this order?</h4><p className="text-[17px] font-[430] text-[#6a6360]">It’s free until Ravi leaves the kitchen.</p></div>
        <Tap stage={stage} onTap={() => s.undo()} className={MAIN}>Cancel order</Tap>
        <Tap stage={stage} onTap={() => s.ask(false)} className={OTHER}>Keep it</Tap>
      </div>
    </Shows>
  );
}

/* --------------------------------------------------------------- the screen */

const Cover = ({ children }: { children: ReactNode }) => <div className="pointer-events-none absolute inset-0 overflow-clip">{children}</div>;

export default function PlacedView({ stage }: At) {
  const s = useRev(stage), packed = s.mapUp && !s.is("placed");
  useEffect(() => {
    for (const { id } of stage.sim.lines) picture(id);
  }, [stage, s.lines.length]);
  return (
    <IPhone stage={stage} dark={() => [stage.sim.wallUp, stage.sim.wallUp]}>
      <div className="absolute inset-0 select-none overflow-clip bg-white" style={{ fontFamily: ANEK, color: INK, fontVariantLigatures: "none" }}>
        {s.past("placing") && <OrderMap stage={stage} />}
        {s.raining && <Cover><div className="fade-in absolute inset-0 bg-[#28435a]/16" /><Rain stage={stage} w={WIDE} h={HIGH} ink="68,97,122" className="left-0 top-0" /></Cover>}
        {!s.mapUp && <Bag stage={stage} />}
        {s.wall && <><Wall stage={stage} /><Feast stage={stage} front={false} /><Tick stage={stage} /></>}
        {(s.isSigned || (s.wall && s.phase === "packing" && !s.unwinding)) && <Placed stage={stage} />}
        {s.burst > 0 && <Feast stage={stage} front />}
        {s.isSigned && <button type="button" data-sound="none" aria-label="Skip to the map" onClick={() => { stage.takeOver(); s.skip(); }} className="absolute inset-0" />}
        {s.loose && packed && (
          <Move stage={stage} className="absolute right-[16px] top-0" to={(x) => ({ y: HIGH - x.tall.x * x.sheet.x - 62 })}>
            <Tap stage={stage} onTap={() => s.back()} label="Back to Ravi" className="drop-in grid size-[48px] place-items-center rounded-full bg-white text-[#d61d15] shadow-[0_2px_12px_rgba(0,0,0,.2)]"><Sf n="location" size={22} /></Tap>
          </Move>
        )}
        {s.saying && <button type="button" data-sound="none" tabIndex={-1} aria-label="Close" onClick={() => { stage.takeOver(); s.message(false); }} className="absolute inset-0" />}
        {s.mapUp && <Sheet stage={stage} />}
        <Cover>
          {s.tosses.map((toss) => (
            <Move key={toss.key} stage={stage} className="absolute left-0 top-0 grid size-[120px] place-items-center" to={() => {
              const f = flight(toss, 60);
              return { x: f.x - 60, y: f.y - 60, s: f.size / 120, r: f.turn, o: f.seen };
            }}><Pic id={toss.id} soon className="max-h-full max-w-full drop-shadow-[0_10px_8px_rgba(0,0,0,.22)]" /></Move>
          ))}
        </Cover>
        <Sure stage={stage} />
      </div>
    </IPhone>
  );
}
