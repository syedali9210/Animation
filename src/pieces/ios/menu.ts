/** Something to eat. Its id is also the name of its pictures: one cut out, one for a card. */
export interface Dish {
  id: string; name: string; note: string; price: number; was?: number; veg: boolean; craving: Craving; rating: number;
  /** More people get this one than anything like it. */
  loved?: boolean;
}

/** What people come looking for, and the picture on it. */
export const CRAVINGS = {
  biryani: ["Biryani", "kadhai"], south: ["Dosa & idli", "dosa"], momos: ["Momos & noodles", "dimsum"], sweets: ["Sweets", "gulab"], chaat: ["Chaat", "samosa"],
  chai: ["Chai & coffee", "chai"], curries: ["Curries", "butterchicken"], shakes: ["Shakes", "coldcoffee"], burgers: ["Burgers & fries", "burger"], pizza: ["Pizza & rolls", "pizza"],
} as const;
export type Craving = keyof typeof CRAVINGS;

const meat = (id: string, name: string, note: string, price: number, craving: Craving, rating: number, more: Partial<Dish> = {}): Dish => ({ id, name, note, price, veg: false, craving, rating, ...more });
const veg = (id: string, name: string, note: string, price: number, craving: Craving, rating: number, more: Partial<Dish> = {}): Dish => ({ id, name, note, price, veg: true, craving, rating, ...more });
const loved = true;

/** Everything on the menu, in the order it's listed. */
export const ALL: Dish[] = [
  meat("burger", "Chicken burger", "Serves 1", 149, "burgers", 4.5, { was: 189, loved }),
  meat("biryani", "Chicken biryani", "Serves 1, with salan", 229, "biryani", 4.6, { was: 279, loved }),
  veg("dosa", "Ghee roast dosa", "1 big one, 3 chutneys", 119, "south", 4.6, { loved }),
  veg("momos", "Veg momos", "7 pieces, chilli chutney", 119, "momos", 4.4, { loved }),
  veg("pizza", "Margherita", "8 inch, wood-fired", 199, "pizza", 4.5, { was: 259, loved }),
  meat("butterchicken", "Butter chicken", "Serves 1", 249, "curries", 4.6, { was: 289 }),
  veg("samosa", "Samosa plate", "5 pieces, 2 chutneys", 89, "chaat", 4.5, { loved }),
  veg("gulab", "Gulab jamun", "8 pieces, warm", 99, "sweets", 4.7, { was: 129, loved }),
  veg("noodles", "Chilli noodles", "Serves 1", 149, "momos", 4.3, { was: 169 }),
  veg("vadapav", "Vada pav", "2 pieces", 59, "chaat", 4.6),
  veg("paneer", "Paneer makhani", "Serves 1", 219, "curries", 4.4),
  meat("chicken", "Chicken box", "4 pieces, wedges and dip", 189, "burgers", 4.4, { was: 229 }),
  veg("coldcoffee", "Cold coffee", "300 ml", 129, "shakes", 4.5, { loved }),
  veg("chai", "Adrak chai", "150 ml", 35, "chai", 4.6, { loved }),
  veg("pavbhaji", "Pav bhaji", "4 pav, extra butter", 129, "chaat", 4.5),
  meat("kadhai", "Kadhai biryani", "Serves 2, with raita", 349, "biryani", 4.5),
  veg("fries", "Peri peri fries", "Serves 1", 99, "burgers", 4.3),
  veg("idli", "Idli sambar", "3 pieces", 79, "south", 4.4),
  meat("dimsum", "Chicken dim sum", "4 pieces, steamed", 149, "momos", 4.3),
  veg("roll", "Veg kathi roll", "2 pieces", 129, "pizza", 4.2),
  veg("sundae", "Brownie sundae", "Serves 1", 159, "sweets", 4.6),
  veg("brownie", "Fudge brownies", "4 pieces", 149, "sweets", 4.5, { was: 179 }),
  veg("dal", "Dal makhani", "Serves 1, cooked overnight", 179, "curries", 4.4),
  veg("panipuri", "Pani puri", "8 puris, fresh pani", 79, "chaat", 4.3),
  veg("mango", "Alphonso shake", "300 ml", 99, "shakes", 4.5),
  veg("kaapi", "Filter kaapi", "150 ml", 45, "chai", 4.6),
  veg("pulao", "Kashmiri pulao", "Serves 1", 149, "biryani", 4.2),
  veg("cake", "Chocolate pastry", "1 slice", 99, "sweets", 4.4),
  veg("donut", "Strawberry donut", "1 piece", 79, "sweets", 4.3),
];
/** Other words people look for them with. */
const WORDS: Record<string, string> = {
  burger: "bun cheese", chicken: "crispy fried wings", fries: "french potato", biryani: "rice dum", kadhai: "chicken rice hyderabadi", pulao: "rice kesar", dosa: "masala breakfast",
  idli: "breakfast", momos: "steamed dumplings", dimsum: "momos dumplings", noodles: "garlic hakka maggi chinese", pizza: "cheese", roll: "wrap frankie", samosa: "snack",
  vadapav: "bombay mumbai snack", panipuri: "golgappa puchka", pavbhaji: "bombay mumbai", butterchicken: "murgh makhani curry", paneer: "butter masala curry sabzi", dal: "curry daal",
  gulab: "mithai meetha dessert", brownie: "chocolate cake dessert", cake: "dessert", sundae: "ice cream dessert", donut: "dessert doughnut", coldcoffee: "iced latte", mango: "aam",
  chai: "tea ginger", kaapi: "coffee",
};
/** Every word you typed starts a word on it. */
export function find(asked: string, veg: boolean) {
  const words = asked.toLowerCase().split(/\s+/).filter(Boolean);
  return ALL.filter((d) => {
    if (veg && !d.veg) return false;
    const all = `${d.name} ${CRAVINGS[d.craving][0]} ${WORDS[d.id] ?? ""}`.toLowerCase().split(/[^a-z]+/);
    return words.every((w) => all.some((a) => a.startsWith(w)));
  });
}
const byId = new Map(ALL.map((d) => [d.id, d]));
export const dish = (id: string) => byId.get(id)!;
export const CHEAP = ["vadapav", "samosa", "panipuri", "gulab", "idli", "chai", "donut", "mango", "kaapi"];

export interface Shelf { title: string; line: string; dishes: string[] }
/** The tabs along the top. Picking one repaints the place. */
export const WORLDS = {
  all: {
    name: "All", picture: "burger", body: "#e3231a", deep: "#8f0f0b", ray: "#f2503b", ink: "#ffffff", dark: true,
    shelves: [
      { title: "Going fast in Indiranagar", line: "Ordered again and again today", dishes: ["biryani", "burger", "momos", "dosa", "coldcoffee", "pizza"] },
      { title: "Room for dessert?", line: "Warm ones and cold ones", dishes: ["gulab", "sundae", "brownie", "donut", "cake"] },
    ],
  },
  night: {
    name: "Late night", picture: "noodles", body: "#111738", deep: "#070a1e", ray: "#1c2450", ink: "#ffffff", dark: true,
    shelves: [
      { title: "Hot at this hour", line: "Still coming off the fire", dishes: ["noodles", "burger", "chicken", "fries", "pizza", "biryani"] },
      { title: "Awake for work?", line: "Nine minutes to your desk", dishes: ["kaapi", "coldcoffee", "brownie", "samosa"] },
      { title: "Something sweet after", line: "Nobody’s counting", dishes: ["sundae", "gulab", "cake", "donut"] },
    ],
  },
  sweet: {
    name: "Sweet", picture: "gulab", body: "#f2a61c", deep: "#c57708", ray: "#ffc14f", ink: "#3f1405", dark: false,
    shelves: [
      { title: "Warm right now", line: "And when it gets to you", dishes: ["gulab", "brownie", "sundae"] },
      { title: "Two spoons or one", line: "We won’t tell", dishes: ["sundae", "cake", "donut", "brownie"] },
      { title: "To sip", line: "Cold, in a sealed glass", dishes: ["mango", "coldcoffee", "kaapi"] },
    ],
  },
  chai: {
    name: "Chai", picture: "chai", body: "#0d5c49", deep: "#07372c", ray: "#177159", ink: "#ffffff", dark: true,
    shelves: [
      { title: "With your chai", line: "Fried after you order", dishes: ["samosa", "vadapav", "panipuri", "roll"] },
      { title: "Not a chai person?", line: "No hard feelings", dishes: ["kaapi", "coldcoffee"] },
      { title: "Make it breakfast", line: "Till 11, and after 5", dishes: ["idli", "dosa", "pavbhaji"] },
    ],
  },
} satisfies Record<string, { name: string; picture: string; body: string; deep: string; ray: string; ink: string; dark: boolean; shelves: Shelf[] }>;
export type World = keyof typeof WORLDS;
export const TABS = Object.keys(WORLDS) as World[];

/** The typeface, and the colors that make it this shop. */
export const ANEK = '"Anek Latin", -apple-system, "Segoe UI", Roboto, sans-serif';
export const RED = "#e3231a", HOT = "#d61d15", BUTTER = "#ffd42a", INK = "#1c1a19", SOFT = "#6a6360", LINE = "#ece6e3", GREEN = "#0b8040", OX = "#3a0806";
