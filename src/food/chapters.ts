/** The film's eight pages and the screen they end on: the second each one starts, and its name. */
export const CHAPTERS: [at: number, name: string][] = [
  [0, "The ticket machine"],
  [14, "214 orders, stacked"],
  [25, "The hungry hour"],
  [33, "A midnight quiz"],
  [43, "Chai against a feast"],
  [52, "Your appetite’s age"],
  [64, "Five stamps"],
  [79, "Your ticket"],
  [89, "Everything you kept"],
];

/** The page that's on at this second. */
export const chapterAt = (t: number) => CHAPTERS.findLastIndex(([at]) => t >= at);
