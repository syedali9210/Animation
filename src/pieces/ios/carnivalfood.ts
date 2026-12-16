/*
 * chaska’s home, as plain lists: what’s on your mind, the Christmas specials, and who delivers to you.
 * The ids are also the names of the pictures.
 */

export const SNOWBALLS = 3;

/** Two rows of them, filled a column at a time. */
export const MINDS = [
  ["Cakes", "cake"], ["Biryani", "biryani"], ["Pizza", "pizza"], ["Burger", "burger"], ["Momos", "momos"], ["Noodles", "noodles"], ["Dosa", "dosa"], ["Ice cream", "sundae"],
  ["Paneer", "paneer"], ["Chai", "chai"], ["Samosa", "samosa"], ["Donuts", "donut"], ["Brownie", "brownie"], ["North Indian", "butterchicken"], ["Gulab jamun", "gulab"], ["Filter coffee", "kaapi"],
] as const;

export interface Special { id: string; name: string; maker: string; price: number; was: number; tag?: "Bestseller" | "New"; meat?: boolean }
export const SPECIALS: Special[] = [
  { id: "cake", name: "Chocolate truffle pastry", maker: "Bake Street", price: 149, was: 199, tag: "Bestseller" },
  { id: "brownie", name: "Walnut fudge brownies", maker: "Bake Street", price: 199, was: 249 },
  { id: "sundae", name: "Pretzel fudge sundae", maker: "Corner Creamery", price: 179, was: 229, tag: "New" },
  { id: "donut", name: "Strawberry sprinkle donut", maker: "Ring Theory", price: 99, was: 129 },
  { id: "chai", name: "Masala chai", maker: "Kettle & Kulhad", price: 49, was: 69 },
  { id: "pizza", name: "Basil margherita pizza", maker: "Forno Twelve", price: 249, was: 349, tag: "Bestseller" },
  { id: "biryani", name: "Chicken dum biryani", maker: "Nawabi Handi", price: 279, was: 349, tag: "Bestseller", meat: true },
  { id: "burger", name: "Double smash burger", maker: "Smash Lab", price: 229, was: 279, meat: true },
];

export interface Place {
  name: string; pic: string; food: string; rating: number; by: string; mins: readonly [number, number]; area: string; km: number; offer: readonly [string, string];
  veg?: boolean; big?: boolean;
  /** Pays double coins this week. */
  double?: boolean;
  dishes: string[];
}
export const PLACES: Place[] = [
  { name: "Nawabi Handi", pic: "biryani", food: "Biryani, Mughlai, Kebabs", rating: 4.4, by: "12K+", mins: [30, 35], area: "HSR Layout", km: 1.8, offer: ["₹125 OFF", "ABOVE ₹349"], dishes: ["Biryani", "Rolls", "Kebabs"] },
  { name: "Bake Street", pic: "cake", food: "Bakery, Desserts, Cakes", rating: 4.6, by: "8.4K+", mins: [20, 25], area: "HSR Layout", km: 0.9, offer: ["₹100 OFF", "ABOVE ₹499"], veg: true, double: true, dishes: ["Cakes", "Brownie", "Plum cake"] },
  { name: "Forno Twelve", pic: "pizza", food: "Pizzas, Italian, Pastas", rating: 4.5, by: "3.2K+", mins: [25, 30], area: "Koramangala", km: 3.1, offer: ["60% OFF", "UPTO ₹120"], big: true, double: true, dishes: ["Pizza"] },
  { name: "Thindi Mane", pic: "dosa", food: "South Indian, Dosa, Idli", rating: 4.5, by: "21K+", mins: [15, 20], area: "HSR Layout", km: 0.6, offer: ["₹50 OFF", "ABOVE ₹199"], veg: true, dishes: ["Dosa", "Idli", "Filter coffee"] },
  { name: "Smash Lab", pic: "burger", food: "Burgers, American, Fast food", rating: 4.2, by: "5K+", mins: [25, 30], area: "Agara", km: 2.4, offer: ["₹100 OFF", "ABOVE ₹299"], dishes: ["Burger", "Fries"] },
  { name: "Corner Creamery", pic: "sundae", food: "Ice cream, Desserts, Shakes", rating: 4.7, by: "2.1K+", mins: [15, 20], area: "HSR Layout", km: 1.1, offer: ["ITEMS", "AT ₹99"], veg: true, big: true, double: true, dishes: ["Ice cream", "Sundae", "Hot chocolate"] },
  { name: "Dumpling Lane", pic: "momos", food: "Momos, Tibetan, Chinese", rating: 4.3, by: "6.7K+", mins: [25, 30], area: "Koramangala", km: 2.8, offer: ["20% OFF", "UPTO ₹50"], dishes: ["Momos", "Noodles", "Thukpa"] },
  { name: "Tandoor Tales", pic: "butterchicken", food: "North Indian, Punjabi, Mughlai", rating: 4.1, by: "9.9K+", mins: [35, 40], area: "BTM Layout", km: 3.9, offer: ["₹150 OFF", "ABOVE ₹499"], dishes: ["North Indian", "Paneer", "Butter chicken", "Gulab jamun"] },
  { name: "Ring Theory", pic: "donut", food: "Donuts, Desserts, Coffee", rating: 4.4, by: "1.5K+", mins: [20, 25], area: "Koramangala", km: 3.3, offer: ["BUY 1 GET 1", "ON ALL DONUTS"], veg: true, big: true, double: true, dishes: ["Donuts"] },
  { name: "Kettle & Kulhad", pic: "chai", food: "Tea, Snacks, Street food", rating: 4.3, by: "11K+", mins: [10, 15], area: "HSR Layout", km: 0.4, offer: ["₹40 OFF", "ABOVE ₹149"], veg: true, dishes: ["Chai", "Samosa", "Hot chocolate"] },
  { name: "Bombay Tawa", pic: "pavbhaji", food: "Street food, Pav bhaji, Chaat", rating: 4.2, by: "4.3K+", mins: [25, 30], area: "Bellandur", km: 4.2, offer: ["₹75 OFF", "ABOVE ₹249"], veg: true, dishes: ["Pav bhaji"] },
  { name: "Seven Woks", pic: "noodles", food: "Chinese, Noodles, Asian", rating: 4, by: "3K+", mins: [30, 35], area: "Agara", km: 2.2, offer: ["30% OFF", "UPTO ₹75"], big: true, dishes: ["Noodles"] },
];
export const LOVED = PLACES.filter((p) => p.rating >= 4.4).sort((a, b) => b.rating - a.rating);

/** The quick filters over the restaurants. */
export const PICKS = {
  "Under 30 mins": (p: Place) => p.mins[1] <= 30,
  "Rating 4.5+": (p: Place) => p.rating >= 4.5,
  "Great offers": (p: Place) => !!p.big,
  "2× coins": (p: Place) => !!p.double,
} as const;
export type Pick = keyof typeof PICKS;

/** By its name, its food or what it makes. */
export function finds(p: Place, words: string) {
  const q = words.trim().toLowerCase(), stem = q.length > 3 && q.endsWith("s") ? q.slice(0, -1) : q;
  return [p.name, p.food, ...p.dishes].some((x) => x.toLowerCase().includes(stem));
}

/* Where things are down the page. */
export const TOP = 62, BAR = 132, HERO = { y: 194, h: 348 };
/** Once the list’s been narrowed, this far down puts it right under the search. */
export const RESULTS = HERO.y + HERO.h + 10 - BAR;
