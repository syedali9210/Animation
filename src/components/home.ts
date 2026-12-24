/** How much of the wall a card gets: one square, two across, two down, both, or enough for a whole phone or a whole Mac. */
export type Size = "small" | "wide" | "tall" | "large" | "phone" | "screen";

/** Not a piece: it has nothing to tune. It's a film of an iPhone app, with a page of its own. */
export const FOOD = "food";

/** Everything on the home screen, in the order it hangs. Anything small fills the gaps the big ones leave. */
export const HOME: [id: string, size: Size][] = [
  [FOOD, "phone"], ["gold", "phone"], ["carnival", "phone"], ["shop", "phone"], ["placed", "phone"], ["location", "phone"], ["rail", "phone"], ["rides", "phone"],
  ["waveform", "screen"], ["review", "screen"], ["clink", "large"], ["cashback", "large"], ["voice", "large"],
  ["command", "screen"], ["drop", "screen"],
  ["match", "screen"], ["tighten", "screen"], ["split", "large"], ["declined", "large"], ["payment", "large"],
  ["nextcut", "wide"], ["mercury", "small"], ["hold", "small"],
  ["waves", "wide"], ["gift", "large"], ["copy", "small"], ["island", "small"],
  ["toast", "wide"], ["sprout", "tall"], ["merge", "large"], ["digits", "small"], ["rubber", "small"],
  ["piggy", "tall"], ["timeline", "wide"], ["toaster", "tall"], ["gooey", "small"], ["orb", "small"],
  ["swipe", "small"], ["beam", "wide"], ["ring", "small"], ["mood", "tall"], ["press", "small"], ["tabs", "wide"],
  ["toggle", "small"], ["thinking", "wide"], ["pixels", "wide"],
];
