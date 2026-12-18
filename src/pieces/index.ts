import type { Piece } from "@/engine/stage";
import { piggy, sprout, toaster } from "./clay";
import { carnival } from "./carnival";
import { cashback, clink, declined } from "./clink";
import { beam, gooey, island, tabs, toast } from "./components";
import { command } from "./command";
import { drop } from "./drop";
import { gift } from "./gift";
import { gold } from "./gold";
import { orb, thinking, timeline } from "./editor";
import { rubber, swipe } from "./gestures";
import { merge, nextcut } from "./cuts";
import { match } from "./match";
import { tighten } from "./tighten";
import { mercury } from "./metal";
import { payment } from "./payment";
import { review } from "./review";
import { location } from "./location";
import { placed } from "./placed";
import { rail } from "./rail";
import { rides } from "./rides";
import { shop } from "./shop";
import { mood } from "./mood";
import { split } from "./split";
import { voiceNote } from "./voice";
import { waveform } from "./waveform";
import { copy, digits, hold, press, toggle } from "./micro";
import { pixels, ring, waves } from "./shaders";

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export const PIECES: Record<string, Piece<any>> = Object.fromEntries(
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  ([waveform, review, match, tighten, gold, carnival, shop, placed, location, rail, rides, voiceNote, drop, command, clink, cashback, declined, split, mercury, payment, gift, piggy, toaster, sprout, mood, press, toggle, copy, hold, digits, toast, tabs, island, gooey, beam, swipe, rubber, nextcut, merge, timeline, thinking, orb, waves, ring, pixels] as Piece<any>[])
    .map((p) => [p.id, p]),
);
