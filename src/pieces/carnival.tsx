import { clamp } from "@/engine/math";
import { motion, Spring } from "@/engine/spring";
import type { Demo, Piece } from "@/engine/stage";
import type { Values } from "@/specs/types";
import { Bauble, boxAt, type Charm, Slots, Snap, Sparks, type Spot, TREE, Wheel } from "./ios/carnivalgames";
import { HERO, type Pick, PICKS, type Place, PLACES, finds, RESULTS, SNOWBALLS, SPECIALS } from "./ios/carnivalfood";
import { hands, later, Screen, Scroll, WIDE } from "./ios/kit";
import { pct } from "./kit";
import { ROOM } from "./phone";

/*
 * A food app with a Christmas carnival in it. You land on the app’s home, and the carnival opens out of its banner:
 * seven pages you push through, a way in, five games and a shop. Every order brings snowballs, every game takes one,
 * and what you win is either coins or something to eat.
 */

export const HIGH = 874;
export const PAGES = ["cover", "advent", "snowball", "spin", "slot", "drop", "store"] as const;
export type Page = (typeof PAGES)[number];
type Scene = "usual" | "out" | "low" | "early" | "offline";

export interface Reward { title: string; detail: string; pic: string; code: string; about: string; terms: string[]; maker?: string; coins?: number }
const treat = (title: string, detail: string, pic: string, code: string, about: string, terms: string[], maker?: string): Reward => ({ title, detail, pic, code, about, terms, maker });
export const coins = (n: number, detail = "Added to your coins"): Reward => ({ title: `${n.toLocaleString("en-IN")} coins`, detail, pic: "coins", code: "", about: "", terms: [], coins: n });

const R = {
  delivery: treat("Free delivery", "On your next 5 orders, from any restaurant", "delivery", "SNOWDROP5", "Delivery fee and the long-distance fee are both on us.", ["Valid on 5 orders till 31 Dec", "Minimum order ₹149", "Doesn’t cover the small cart fee"]),
  pizza: treat("₹100 off pizza", "On any pizza order above ₹399", "pizza", "XMASPIE100", "Wood-fired pizza from twelve kitchens across the city, out of the oven in ninety seconds.", ["One use per account", "Minimum order ₹399", "Can’t be combined with other coupons"], "Forno Twelve"),
  brownies: treat("Free brownie box", "Four fudge brownies with orders above ₹299", "brownie", "BROWNIEBOX", "Small-batch brownies and cakes, baked through the night and out by breakfast.", ["One box per order", "Minimum order ₹299", "While stocks last at the bakery"], "Bake Street"),
  feast: treat("₹150 off your feast", "On orders above ₹799, for the Christmas table", "biryani", "FEAST150", "For the big order: biryani handis, platters, family packs.", ["One use per account", "Minimum order ₹799", "Valid till 31 Dec, 11:59 PM"]),
  sundae: treat("Free sundae", "With any dessert order above ₹249", "sundae", "SUNDAESNOW", "Hand-churned ice cream and hot fudge, from the same corner since 1998.", ["Minimum order ₹249", "One per account", "The sundae is added to your order free"], "Corner Creamery"),
  jackpot: treat("₹250 off your feast", "Jackpot! On orders above ₹999", "biryani", "JINGLE250", "Three coins in a row. Use it on the biggest order of the season.", ["One use per account", "Minimum order ₹999", "Valid till 31 Dec, 11:59 PM"]),
  donuts: treat("Free donut box", "Six glazed donuts", "donut", "DONUT6", "Glazed donuts, rolled and fried every morning.", ["One per account"], "Ring Theory"),
};

/** Round the wheel, clockwise from the top. */
export const WHEEL = [R.delivery, R.pizza, coins(50), R.brownies, R.feast, R.sundae];
/** The boxes under the tree, left to right. */
export const BOXES = [R.feast, coins(25), coins(10), R.delivery, coins(10), coins(25), R.pizza];
/** What the carnival opened out of: where it was on the home, and which part of the first page it shows. */
export interface Doorway { x: number; y: number; w: number; h: number; r: number; peek: number }
export interface Shelf { id: string; reward: Reward; price: number; left?: number; gone?: boolean; claimed?: boolean }
export interface Card { prize?: Reward; hit: number; turned: number; shown: boolean }
export type Door = { day: number; state: "opened" | "missed" | "today" | "later"; paid: number };

/* Where things are on the screen. Everything that flies needs to know. */
export const COUNTER = { coins: { x: 318, y: 86 }, tickets: { x: 254, y: 86 }, balls: { x: 190, y: 86 } };
export const DOORS = { x: 60, y: 383, size: 50, step: 58 };
export const doorAt = (day: number): Spot => ({ x: DOORS.x + 25 + ((day - 1) % 5) * DOORS.step, y: DOORS.y + 25 + Math.floor((day - 1) / 5) * DOORS.step });
export const CARDS = { x: 56.2, y: 308, w: 89.9, h: 100.7, gap: 10 };
export const cardAt = (i: number): Spot => ({ x: CARDS.x + CARDS.w / 2 + (i % 3) * (CARDS.w + CARDS.gap), y: CARDS.y + CARDS.h / 2 + Math.floor(i / 3) * (CARDS.h + CARDS.gap) });
export const HUB = { x: 201, y: 431.6, d: 286, rim: 19 };
export const REELS = { x: 79, y: 355.6, w: 244, h: 198, reel: 78, gap: 5, row: 66 };
export const LEVER = { x: 359, y: 454.6, long: 58 };
export const PINE = { x: 26, y: 242 };
export const PRIZE: Spot = { x: 201, y: 320 };
export const SHELF = { w: 281.4, gap: 14, y: 277.4, h: 414.5 };

const TODAY = 20, STREAK = 50, A_DOOR = 1.3;

export class CarnivalSim extends Screen {
  scene: Scene;
  online: boolean;
  /* The home. What’s in your bag here is what brings the snowballs. */
  feed = new Scroll();
  rows = { minds: new Scroll(0, WIDE), specials: new Scroll(0, WIDE), kinds: new Scroll(0, WIDE), loved: new Scroll(0, WIDE), picks: new Scroll(0, WIDE) };
  words = "";
  veg = false;
  mind = "";
  picks: Pick[] = [];
  hearts: string[] = [];
  bag: Record<string, number> = {};
  placedAt = -9;
  past = false;
  /** 0 on the home, 1 in the carnival. */
  inside = new Spring(0);
  from: Doorway = { x: 0, y: HERO.y, w: WIDE, h: HERO.h, r: 0, peek: 88 };

  pager = new Snap(HIGH, PAGES.length, HIGH);
  shelf = new Snap(SHELF.w + SHELF.gap, 4, 402);
  fx = new Sparks();
  wheel = new Wheel();
  slots = new Slots();
  bauble = new Bauble();

  /* What you’ve got. `shown` catches up as the coins land. */
  coins: number;
  shown: number;
  balls: number;
  rewards: Reward[] = [R.delivery];
  bumped = { coins: -9, tickets: -9, balls: -9 };

  /* Advent. */
  doors: Door[];
  streak = 6;
  opening = -1;
  note: { day: number; text: string; at: number } | null = null;

  /* Snowballs. */
  board: Card[] = [];
  throws = 3;
  throwing = false;
  private round = -1;

  /* The wheel, the reels and the tree. */
  asking = false;
  winner = -1;
  wonAt = -9;
  line: { charms: Charm[]; at: number } | null = null;
  tense = -1;
  pulling = false;
  dropping = false;
  lid: { box: number; at: number } | null = null;
  hungAt = -9;
  private spins = 0;
  private pulls = 0;
  private drops = 0;
  private where = -1;

  /* The shop. */
  shelves: Shelf[] = [
    { id: "sundae", reward: R.sundae, price: 450, left: 38 }, { id: "brownie", reward: R.brownies, price: 600 },
    { id: "pizza", reward: R.pizza, price: 900 }, { id: "donut", reward: R.donuts, price: 700, gone: true },
  ];
  claiming = "";
  refused = -9;

  /* What you’ve just won, coming out of wherever you won it. */
  prize: { reward: Reward; from: Spot; plain: boolean; leaving: boolean } | null = null;
  pop = new Spring(0);
  sheet: Reward | null = null;
  up = new Spring(0);
  copied = -9;
  /** One line at the bottom that says what just happened. */
  said: { text: string; at: number } | null = null;

  constructor(values: Values) {
    super(values);
    this.scene = values.case ?? "usual";
    this.online = this.scene !== "offline";
    this.coins = this.shown = this.scene === "low" ? 120 : 1380;
    this.balls = this.scene === "out" ? 0 : 9;
    const out = this.scene === "out";
    this.doors = Array.from({ length: 24 }, (_, i) => {
      const day = i + 1;
      return { day, paid: [10, 15, 10, 20, 10, 25, 15][day % 7], state: day === 11 ? "missed" : day < 15 || (day === 15 && out) ? "opened" : day === 15 ? "today" : "later" };
    });
    this.deal();
    if (out) {
      this.deal();
      this.streak = 7;
      this.doors[14].paid = TODAY;
      this.turnRest(-9);
      this.board[4].hit = -9;
      this.board[4].prize = R.sundae;
      this.throws = 0;
    }
    const at: Record<Scene, Page> = { usual: "cover", out: "snowball", low: "store", early: "advent", offline: "spin" };
    this.pager.jump(PAGES.indexOf(at[this.scene]) * HIGH);
    // Every bad day is in the carnival, so those start there.
    if (this.scene !== "usual") this.inside.jump(1);
  }

  get page() {
    return this.pager.page;
  }
  get today() {
    return this.doors.find((d) => d.state === "today");
  }
  /** A game’s in the middle of something, so the pages stay where they are. */
  get locked() {
    return !!this.prize || !!this.sheet;
  }
  protected get mid() {
    return this.locked || this.wheel.spinning || this.slots.spinning || this.dropping || this.throwing || this.opening >= 0;
  }
  clean() {
    this.become(new CarnivalSim(this.values) as this);
  }
  cancel() {
    super.cancel();
    this.pager.drop(0);
  }

  /* -------------------------------------------------------------------- home */

  get playing() {
    return this.inside.target === 1;
  }
  /** Into the carnival, out of whatever you pressed. The banner, if nobody says. */
  enter(from: Doorway = { x: 0, y: HERO.y - this.feed.x, w: WIDE, h: HERO.h, r: 0, peek: 88 }) {
    if (this.playing) return;
    this.from = from;
    if (this.inside.x < 0.01) this.pager.jump(0);
    this.feed.drop(0);
    this.inside.target = 1;
    this.cue?.("open");
    this.rev++;
  }
  exit() {
    if (this.locked || !this.playing) return;
    this.inside.target = 0;
    this.cue?.("shut");
    this.rev++;
  }
  get narrowed() {
    return this.veg || !!this.mind || this.picks.length > 0 || !!this.words.trim();
  }
  get places(): Place[] {
    return PLACES.filter((p) => (!this.veg || p.veg) && (!this.mind || p.dishes.includes(this.mind)) && this.picks.every((k) => PICKS[k](p)) && (!this.words.trim() || finds(p, this.words)));
  }
  /** Narrow the restaurants. The rest of the page folds away, and they come up under the search. */
  narrow(to: { words?: string; veg?: boolean; mind?: string; picks?: Pick[] }) {
    const before = this.narrowed;
    Object.assign(this, to);
    this.cue?.("tick");
    if (this.narrowed && (!before || this.feed.x > RESULTS)) {
      if (this.feed.x > RESULTS) this.feed.jump(RESULTS);
      else this.feed.glide(RESULTS, 0.45);
    }
    this.rev++;
  }
  heart(name: string) {
    this.hearts = this.hearts.includes(name) ? this.hearts.filter((n) => n !== name) : [...this.hearts, name];
    this.cue?.("tick");
    this.rev++;
  }
  put(id: string, by: 1 | -1) {
    const n = Math.max(0, (this.bag[id] ?? 0) + by);
    this.bag = { ...this.bag, [id]: n };
    this.cue?.(by > 0 ? "snap" : "tick");
    this.rev++;
  }
  get items() {
    return Object.values(this.bag).reduce((a, n) => a + n, 0);
  }
  get total() {
    return SPECIALS.reduce((a, s) => a + s.price * (this.bag[s.id] ?? 0), 0);
  }
  get ordered() {
    return this.placedAt >= 0;
  }
  /** Off it goes, and here are your snowballs. */
  place() {
    if (!this.items || this.ordered) return;
    const at = (this.placedAt = this.t);
    this.bag = {};
    this.balls += SNOWBALLS;
    this.cue?.("done");
    this.rev++;
    this.soon.in(2.8, () => {
      if (this.placedAt === at) this.placedAt = -9;
      this.rev++;
    });
  }

  go(page: number) {
    if (this.locked) return;
    this.pager.go(page);
    this.cue?.("tap");
  }
  private can() {
    if (this.online && this.balls > 0 && !this.locked) return true;
    this.cue?.("no");
    return false;
  }
  private use() {
    this.balls--;
    this.bumped.balls = this.t;
  }
  say(text: string) {
    this.said = { text, at: this.t };
    this.rev++;
    this.soon.in(2.4, () => {
      if (this.said && this.t - this.said.at > 2.3) this.said = null;
      this.rev++;
    });
  }
  /** Out of snowballs. Dinner brings three more. */
  order() {
    this.balls += SNOWBALLS;
    this.bumped.balls = this.t;
    this.cue?.("done");
    this.say("Dinner’s ordered. Here are 3 more snowballs");
  }

  /* ------------------------------------------------------------------ advent */

  get seventh() {
    return this.streak % 7 === 6;
  }
  knock(day: number) {
    const door = this.doors[day - 1];
    if (door?.state === "today") return this.open();
    this.cue?.(door?.state === "opened" ? "tick" : "no");
    this.note = { day, at: this.t, text: !door ? "Opens on Christmas Day" : door.state === "opened" ? `${door.paid} coins on ${day} Dec` : door.state === "missed" ? `Missed on ${day} Dec` : `Opens on ${day} Dec` };
    this.rev++;
    const { at } = this.note;
    this.soon.in(1.8, () => {
      if (this.note?.at === at) this.note = null;
      this.rev++;
    });
  }
  open() {
    const door = this.today;
    if (!door || !this.online || this.opening >= 0 || this.locked) return void this.cue?.("no");
    const from = doorAt(door.day);
    this.note = null;
    this.opening = this.t;
    this.cue?.("open");
    this.rev++;
    this.soon.in(0.3, () => this.fx.sparks(from, 14));
    this.soon.in(A_DOOR, () => {
      const seventh = this.seventh;
      door.state = "opened";
      door.paid = TODAY;
      this.streak++;
      this.opening = -1;
      this.win(coins(TODAY + (seventh ? STREAK : 0), seventh ? `${TODAY} for day ${door.day}, and ${STREAK} for 7 days in a row` : `For day ${door.day} of your calendar`), from);
    });
  }

  /* --------------------------------------------------------------- snowballs */

  deal() {
    this.round++;
    this.board = Array.from({ length: 9 }, () => ({ hit: -1, turned: -1, shown: false }));
    this.throws = 3;
    this.rev++;
  }
  redeal() {
    this.cue?.("slide");
    this.deal();
  }
  get over() {
    return this.throws === 0 || (this.balls === 0 && this.board.some((c) => c.hit !== -1));
  }
  private turnRest(at: number) {
    const rest = this.round % 2 ? [coins(20), coins(1000), R.delivery, R.sundae, coins(5), R.brownies, coins(10), R.pizza] : [R.delivery, coins(10), R.brownies, coins(50), R.sundae, coins(5), coins(20), R.pizza];
    let n = 0;
    for (const c of this.board) {
      if (c.hit !== -1) continue;
      c.prize = rest[n % 8];
      c.shown = true;
      c.turned = at + n++ * 0.07;
    }
    this.rev++;
  }
  /** Throw one at a card. What’s under it was settled before it left your hand. */
  hurl(i: number) {
    const card = this.board[i];
    if (card.shown || card.hit !== -1) {
      if (card.hit !== -1 && card.prize && !card.prize.coins && !this.locked) this.look(card.prize);
      return;
    }
    if (this.throwing || this.throws === 0 || !this.can()) return;
    const n = 3 - this.throws, to = cardAt(i);
    const prize = (this.round % 2 ? [coins(10), R.brownies, coins(30)] : [coins(20), R.sundae, coins(1000, "Jackpot! Spend them in Santa’s store")])[n];
    this.use();
    this.throws--;
    this.throwing = true;
    this.cue?.("send");
    this.rev++;
    this.fx.ball({ x: 201 + (to.x - 201) * 0.35, y: HIGH + 40 }, to, () => {
      card.hit = this.t;
      card.prize = prize;
      card.turned = this.t + 0.22;
      this.fx.splat(to);
      this.cue?.("thud");
      this.rev++;
      this.soon.in(0.7, () => {
        this.rev++;
        if (!prize.coins) {
          this.after = () => this.threw();
          return this.win(prize, to, true);
        }
        const big = prize.coins >= 1000;
        if (big) this.fx.confetti({ x: to.x, y: to.y - 40 }, 100);
        this.pay(prize.coins, big ? 8 : 4, to, big ? 70 : 40);
        this.soon.in(big ? 1.6 : 1.1, () => this.threw());
      });
    });
  }
  private threw() {
    if (!this.over) this.throwing = false;
    else {
      this.turnRest(this.t);
      this.soon.in(0.9, () => {
        this.throwing = false;
        this.rev++;
      });
    }
    this.rev++;
  }

  /* ------------------------------------------------------------------- wheel */

  spin(push: number | null = null) {
    if (this.wheel.spinning || this.asking || !this.can()) return;
    const slice = this.spins++ % 2 ? 4 : 0;
    this.use();
    this.winner = -1;
    const start = () => {
      this.asking = false;
      this.wheel.spin(slice, push, this.values.spin ?? 5.2, () => {
        this.winner = slice;
        this.wonAt = this.t;
        const top = { x: HUB.x, y: HUB.y - 97 };
        this.fx.confetti(top, 60, 0.85);
        this.fx.sparks(top, 14, "#fff");
        this.cue?.("done");
        this.rev++;
        this.soon.in(1.05, () => this.win(WHEEL[slice], top));
      });
      this.cue?.("lever");
      this.rev++;
    };
    this.rev++;
    if (push !== null) return start();
    // It asks first. The answer’s here before the wheel moves.
    this.asking = true;
    this.cue?.("tap");
    this.soon.in(0.38, start);
  }
  grabWheel(x: number, y: number) {
    if (!this.locked) this.wheel.grab(Math.atan2(y - HUB.y, x - HUB.x));
  }
  throwWheel() {
    const v = this.wheel.letGo();
    if (Math.abs(v) > 4) this.spin(v);
  }

  /* ------------------------------------------------------------------- reels */

  private start() {
    const won = this.pulls++ % 2 === 1, charms: Charm[] = won ? ["coins", "coins", "coins"] : ["burger", "burger", "coins"];
    this.use();
    this.pulling = true;
    this.line = null;
    this.rev++;
    this.slots.pull(() => {
      this.cue?.("lever");
      this.slots.spin(charms, this.values.hold ?? 1.25, (i) => {
        this.cue?.("thud");
        if (i === 1) this.tense = this.t;
        if (i < 2) return void this.rev++;
        this.tense = -1;
        this.pulling = false;
        this.line = { charms, at: this.t };
        const mid = { x: REELS.x + REELS.w / 2, y: REELS.y + REELS.h / 2 };
        if (won) {
          this.cue?.("finish");
          this.fx.confetti({ x: mid.x, y: REELS.y }, 90, 0.95);
        }
        this.rev++;
        this.soon.in(won ? 1.25 : 0.9, () => this.win(won ? R.jackpot : coins(15, "So close! Two burgers. Here’s something for trying"), mid));
      });
    });
  }
  pull() {
    if (!this.pulling && !this.slots.spinning && this.can()) this.start();
  }
  grabLever(dy: number) {
    if (!this.pulling && !this.slots.spinning && !this.locked) this.slots.hold(Math.acos(clamp(1 - dy / LEVER.long, -1, 1)));
  }
  dropLever() {
    const a = this.slots.held;
    if (a === null) return;
    if (a > Math.PI * 0.55 && this.can()) this.start();
    else this.slots.pull(null);
  }

  /* -------------------------------------------------------------------- tree */

  drop() {
    if (this.dropping || this.lid || !this.can()) return;
    const box = [5, 6, 3][this.drops++ % 3];
    this.use();
    this.dropping = true;
    const { opens } = this.bauble.drop(box, this.values.gravity ?? 2100);
    this.lid = { box, at: this.t + opens - this.bauble.t };
    this.cue?.("tick");
    this.rev++;
  }
  private caught() {
    const { box } = this.lid!, prize = BOXES[box], p = boxAt(box), at = { x: PINE.x + p.x, y: PINE.y + p.y };
    if (motion.reduced) this.lid!.at = this.t;
    this.cue?.(prize.coins ? "coin" : "done");
    this.fx.sparks({ x: at.x, y: at.y - 12 }, 14);
    if (!prize.coins) this.fx.confetti({ x: at.x, y: at.y - 24 }, 70, 0.8);
    this.after = () => {
      this.bauble.hang();
      this.lid = null;
      this.hungAt = this.t;
      this.rev++;
    };
    this.soon.in(prize.coins ? 0.7 : 1, () => {
      this.dropping = false;
      this.win(prize, at);
    });
  }

  /* -------------------------------------------------------------------- shop */

  short(s: Shelf) {
    return Math.max(0, s.price - this.coins);
  }
  claim(i: number) {
    const s = this.shelves[i];
    if (this.claiming || this.locked) return;
    if (this.shelf.page !== i) {
      this.shelf.go(i);
      return void this.cue?.("tick");
    }
    if (s.claimed) return this.look(s.reward);
    if (!this.online || s.gone || this.short(s)) {
      this.refused = this.t;
      return void this.cue?.("no");
    }
    this.coins -= s.price;
    this.claiming = s.id;
    this.cue?.("tap");
    this.rev++;
    const to = { x: 201, y: SHELF.y + 150 };
    this.fx.coins(8, COUNTER.coins, to, 12, (n) => {
      this.shown = n === 7 ? this.coins : this.shown - Math.floor(s.price / 8);
      this.bumped.coins = this.t;
      this.cue?.("coin", n / 8);
    });
    this.soon.in(1.35, () => {
      s.claimed = true;
      if (s.left) s.left--;
      this.claiming = "";
      this.win(s.reward, to);
    });
  }

  /* -------------------------------------------------------------- what you won */

  private after: (() => void) | null = null;
  private pay(n: number, pieces: number, from: Spot, scatter: number) {
    this.coins += n;
    const each = Math.floor(n / pieces);
    this.fx.coins(pieces, from, COUNTER.coins, scatter, (i) => {
      this.shown = Math.min(this.coins, this.shown + (i === pieces - 1 ? n - each * (pieces - 1) : each));
      this.bumped.coins = this.t;
      this.cue?.("coin", i / pieces);
    });
  }
  private win(reward: Reward, from: Spot, plain = false) {
    this.prize = { reward, from, plain, leaving: false };
    this.pop.jump(0);
    this.pop.target = 1;
    this.fx.shower();
    this.cue?.("finish");
    this.rev++;
    const { prize } = this;
    if (!reward.coins) this.soon.in(plain ? 0.5 : 1.1, () => this.prize === prize && !prize.leaving && !this.sheet && this.look(reward));
  }
  look(reward: Reward) {
    this.sheet = reward;
    this.copied = -9;
    this.up.target = 1;
    this.cue?.("open");
    this.rev++;
  }
  copy() {
    this.copied = this.t;
    this.cue?.("snap");
    this.rev++;
  }
  private leave() {
    const { prize } = this;
    if (!prize) return;
    prize.leaving = true;
    this.pop.target = 0;
    this.soon.in(0.36, () => {
      if (this.prize === prize) this.prize = null;
      this.after?.();
      this.after = null;
      this.rev++;
    });
    this.rev++;
  }
  collect() {
    const { prize } = this;
    if (!prize?.reward.coins || prize.leaving) return;
    this.cue?.("tap");
    this.pay(prize.reward.coins, clamp(Math.floor(prize.reward.coins / 5), 3, 10), { x: PRIZE.x, y: PRIZE.y - 40 }, 40);
    this.leave();
  }
  /** The coupon goes down, and the prize goes up into your rewards. */
  close() {
    if (!this.sheet) return;
    const { sheet } = this, won = this.prize;
    this.up.target = 0;
    this.cue?.("shut");
    this.soon.in(0.3, () => {
      if (this.up.target === 0) this.sheet = null;
      this.rev++;
    });
    if (won && !won.leaving) {
      this.fx.ticket(PRIZE, COUNTER.tickets, () => {
        this.rewards = [sheet, ...this.rewards];
        this.bumped.tickets = this.t;
        this.cue?.("snap");
        this.rev++;
      });
      this.leave();
    }
    this.rev++;
  }

  protected move(dt: number) {
    const { response = 0.5, damping = 0.72 } = this.values;
    this.inside.step(dt, this.playing ? 0.52 : 0.46, this.playing ? 0.88 : 1);
    this.feed.step(dt);
    for (const row of Object.values(this.rows)) row.step(dt);
    if (this.past !== this.feed.x > HERO.h) {
      this.past = !this.past;
      this.rev++;
    }
    this.pager.step(dt);
    this.shelf.step(dt);
    // A finger moves these between steps, so it’s compared with the last one drawn.
    const where = this.pager.page * 10 + this.shelf.page;
    if (where !== this.where) this.rev++;
    this.where = where;
    this.fx.step(dt);
    this.wheel.step(dt);
    if (this.wheel.ticked && this.wheel.spinning) this.cue?.("tick");
    this.slots.step(dt);
    if (this.slots.ticked) this.cue?.("step", 0.4);
    this.bauble.step(dt);
    if (this.bauble.bumped) this.cue?.("step", clamp((this.bauble.p.y - TREE.peg) / 260, 0, 1));
    if (this.bauble.landed) this.caught();
    this.pop.step(dt, this.prize?.leaving ? 0.32 : response, this.prize?.leaving ? 1 : damping);
    this.up.step(dt, this.up.target ? 0.45 : 0.36, this.up.target ? 0.88 : 1);
  }
}

const load = later<CarnivalSim>(() => import("./ios/CarnivalView"));

/* The scripts. */
const PUSH = [320, 660] as const, page = (p: Page) => PAGES.indexOf(p) * HIGH;

/** How long it looks round the home first. */
const HOME = 7.6;
function usual(d: Demo, s: CarnivalSim) {
  const h = hands(d, s.finger), t = (at: number) => at + HOME;
  d.at(0.02, () => s.clean());
  h.flick(2, [300, 660], () => s.feed, 420, 1.1);
  h.flick(4.2, [300, 420], () => s.feed, 0, 0.9);
  h.tap(6.4, [201, 474], () => s.enter());
  h.tap(t(2.2), [201, 608], () => s.go(1));
  h.tap(t(4), [201, 740], () => s.open());
  h.tap(t(7), [201, PRIZE.y + 190], () => s.collect());
  h.flick(t(8.8), PUSH, () => s.pager, page("snowball"));
  h.tap(t(10.2), () => [cardAt(4).x, cardAt(4).y], () => s.hurl(4));
  h.flick(t(12.9), PUSH, () => s.pager, page("spin"));
  h.tap(t(14.2), [201, 690], () => s.spin());
  h.tap(t(23.8), [201, 806], () => s.close());
  h.flick(t(25.4), PUSH, () => s.pager, page("slot"));
  h.drag(t(26.9), 0.5, [LEVER.x, LEVER.y - 58], [LEVER.x, LEVER.y + 56], { move: (_, y) => s.grabLever(y - LEVER.y + 58), up: () => s.dropLever() });
  h.tap(t(33.4), [201, PRIZE.y + 190], () => s.collect());
}
function out(d: Demo, s: CarnivalSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2.4, [201, 721], () => s.order());
  h.tap(4.9, [201, 721], () => s.redeal());
  h.tap(6.4, () => [cardAt(1).x, cardAt(1).y], () => s.hurl(1));
}
function low(d: Demo, s: CarnivalSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(1.8, [288, 660], () => s.claim(0));
  h.flick(3.6, [320, 420], () => s.pager, page("drop"));
  h.tap(5.2, [201, 720], () => s.drop());
  h.tap(9.9, [201, PRIZE.y + 190], () => s.collect());
}
function early(d: Demo, s: CarnivalSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(1.6, () => [doorAt(22).x, doorAt(22).y], () => s.knock(22));
  h.tap(3.6, () => [doorAt(11).x, doorAt(11).y], () => s.knock(11));
  h.tap(5.6, () => [doorAt(25).x, doorAt(25).y], () => s.knock(25));
}
function offline(d: Demo, s: CarnivalSim) {
  const h = hands(d, s.finger);
  d.at(0.02, () => s.clean());
  h.tap(2, [201, 690], () => s.spin());
  h.flick(3.8, PUSH, () => s.pager, page("slot"));
}

export const carnival: Piece<CarnivalSim> = {
  id: "carnival",
  room: ROOM,
  duration: 35.5 + HOME,
  marks: [
    [0, "The home"], [2, "Look round"], [6.4, "Play now"],
    ...([[2.2, "Start playing"], [4, "Open today’s door"], [7, "Collect the coins"], [8.8, "Next game"], [10.2, "Throw a snowball"], [12.9, "Next game"], [14.2, "Spin"], [21, "Free delivery"], [23.8, "Into your rewards"], [25.4, "Next game"], [26.9, "Pull the lever"], [33.4, "So close"]] as const).map(([t, says]): [number, string] => [t + HOME, says]),
  ],
  poster: 1.2,
  tracks: [
    { label: "Into the carnival", read: (s) => s.inside.x, show: pct },
    { label: "Down the pages", read: (s) => s.pager.x / HIGH, show: (n) => `page ${(n + 1).toFixed(1)}` },
    { label: "Wheel", read: (s) => s.wheel.left, show: pct },
    { label: "Last reel", read: (s) => s.slots.speed[2], show: (n) => `${n.toFixed(1)} a second` },
    { label: "The prize", read: (s) => s.pop.x, show: pct },
  ],
  create: (v) => new CarnivalSim(v),
  demo: usual,
  cases: {
    out: { duration: 10, marks: [[0, "None left"], [2.4, "Order dinner"], [4.9, "New board"], [6.4, "Throw"]], poster: 1.2, demo: out },
    low: { duration: 12, marks: [[0, "The store"], [1.8, "Not enough"], [3.6, "Back to a game"], [5.2, "Drop a bauble"], [9.9, "Collect"]], poster: 1.2, demo: low },
    early: { duration: 8, marks: [[0, "The calendar"], [1.6, "The 22nd"], [3.6, "The one you missed"], [5.6, "Christmas Day"]], poster: 2.2, demo: early },
    offline: { duration: 7, marks: [[0, "No internet"], [2, "Try anyway"], [3.8, "The next one"]], poster: 1.2, demo: offline },
  },
  View: load,
};
