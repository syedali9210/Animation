/**
 * Draws Mood and writes it out as a Rive file: `npm run rive`.
 * Shapes, gradients, timelines, and a state machine that blends between three faces. Rive's own runtime plays it.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* The format: a short header, then objects one after another, each a type and a list of properties. */

const bytes: number[] = [];
const whole = (n: number) => {
  for (; n > 127; n = Math.floor(n / 128)) bytes.push((n % 128) | 128);
  bytes.push(n);
};
const view = new DataView(new ArrayBuffer(4));
const four = () => bytes.push(...new Uint8Array(view.buffer));
const WRITE = {
  whole,
  real: (n: number) => { view.setFloat32(0, n, true); four(); },
  color: (s: string) => {
    const [, rgb, a = "ff"] = s.match(/^#(.{6})(..)?$/)!;
    view.setUint32(0, parseInt(a + rgb, 16), true);
    four();
  },
  text: (s: string) => {
    const b = new TextEncoder().encode(s);
    whole(b.length);
    bytes.push(...b);
  },
};

/** Every property used here: its number, and how it's written. */
const P = {
  name: [4, "text"], parent: [5, "whole"], width: [7, "real"], height: [8, "real"],
  x: [13, "real"], y: [14, "real"], rotation: [15, "real"], scaleX: [16, "real"], scaleY: [17, "real"], opacity: [18, "real"],
  w: [20, "real"], h: [21, "real"], vx: [24, "real"], vy: [25, "real"], radius: [26, "real"], corner: [31, "real"], closed: [32, "whole"],
  startY: [33, "real"], endX: [34, "real"], endY: [35, "real"], startX: [42, "real"], solid: [37, "color"], stop: [38, "color"], position: [39, "real"],
  thickness: [47, "real"], cap: [48, "whole"], join: [49, "whole"], object: [51, "whole"], property: [53, "whole"],
  title: [55, "text"], fps: [56, "whole"], duration: [57, "whole"], loop: [59, "whole"],
  x1: [63, "real"], y1: [64, "real"], x2: [65, "real"], y2: [66, "real"], frame: [67, "whole"], easing: [68, "whole"], ease: [69, "whole"], value: [70, "real"], tint: [88, "color"],
  turn: [82, "real"], reach: [83, "real"], source: [92, "whole"],
  label: [138, "text"], number: [140, "real"], plays: [149, "whole"], to: [151, "whole"], when: [155, "whole"], mix: [158, "whole"], clip: [165, "whole"], at: [166, "real"], by: [167, "whole"],
} as const;
type Props = Partial<Record<keyof typeof P, number | string>>;

const T = {
  backboard: 23, artboard: 1, node: 2, shape: 3, ellipse: 4, rectangle: 7, path: 16, corner: 5, curve: 35, fill: 20, stroke: 24, solid: 18, linear: 22, radial: 17, stop: 19, clipping: 42, ease: 28,
  animation: 31, keyed: 25, property: 26, double: 30, color: 37,
  machine: 53, layer: 57, number: 56, trigger: 58, plays: 61, any: 62, entry: 63, exit: 64, transition: 65, onTrigger: 68, blend: 76, blended: 75,
};
function put(type: keyof typeof T, props: Props = {}) {
  whole(T[type]);
  for (const [k, v] of Object.entries(props)) {
    const [id, kind] = P[k as keyof typeof P];
    whole(id);
    (WRITE[kind] as (v: number | string) => void)(v as never);
  }
  whole(0);
}

bytes.push(...new TextEncoder().encode("RIVE"));
[7, 0, 0, 0].forEach(whole);
put("backboard");

/* The drawing. What's added first is in front. */

const W = 360, H = 300;
put("artboard", { name: "Mood", width: W, height: H });
let count = 1;
const add = (type: keyof typeof T, props: Props = {}) => {
  put(type, props);
  return count++;
};
const softly = add("ease", { x1: 0.37, y1: 0, x2: 0.63, y2: 1 });
const outward = add("ease", { x1: 0.16, y1: 1, x2: 0.3, y2: 1 });
const inward = add("ease", { x1: 0.6, y1: 0, x2: 0.9, y2: 0.5 });

const node = (parent: number, x = 0, y = 0, more: Props = {}) => add("node", { parent, x, y, ...more });
const solid = (shape: number, color: string) => add("solid", { parent: add("fill", { parent: shape }), solid: color });
/** A ball of light. Returns the stops, to change them by. */
const glow = (shape: number, x: number, y: number, r: number, stops: [color: string, at: number][]) => {
  const g = add("radial", { parent: add("fill", { parent: shape }), startX: x, startY: y, endX: x + r, endY: y });
  return stops.map(([stop, position]) => add("stop", { parent: g, stop, position }));
};
const round = (parent: number, x: number, y: number, w: number, h: number, more: Props = {}) => {
  const shape = add("shape", { parent, x, y, ...more });
  return { shape, path: add("ellipse", { parent: shape, w, h }) };
};
const Q = Math.PI / 2;

const hop = node(0, W / 2, 246);
const lungs = node(hop);
const face = node(lungs, 0, -84);

/* Eyes. Each looks out through a window, and closes when the window comes down. */
const eyes = node(face, 0, -8);
const eye = [-1, 1].map((side) => {
  const at = node(eyes, 31 * side);
  const lid = node(at, 0, -30, { rotation: 0.34 * side });
  const open = add("shape", { parent: lid, y: 40 });
  add("rectangle", { parent: open, w: 80, h: 80, corner: 0 });
  const inside = node(at);
  add("clipping", { parent: inside, source: open });
  const shine = round(inside, -4, -6, 8, 8);
  solid(shine.shape, "#ffffff");
  const glint = round(inside, 4.5, 6, 4, 4);
  solid(glint.shape, "#ffffff99");
  const ball = round(inside, 0, 0, 19, 24);
  solid(ball.shape, "#2b1226");
  return { lid, ball: ball.path };
});
const brow = [-1, 1].map((side) => {
  const shape = add("shape", { parent: face, x: 31 * side, y: -36 });
  add("rectangle", { parent: shape, w: 22, h: 6, corner: 3 });
  return { shape, ink: solid(shape, "#2b1226") };
});

/* The mouth: four points, from a frown all the way to a grin. */
const tongue = round(face, 0, 80, 44, 34);
solid(tongue.shape, "#ff7385");
const mouth = add("shape", { parent: face, y: 26 });
const lips = add("path", { parent: mouth, closed: 1 });
const corners = [add("corner", { parent: lips, vx: -18, vy: 0 })];
const upper = add("curve", { parent: lips, vx: 0, vy: 0, turn: 0, reach: 10 });
corners.push(add("corner", { parent: lips, vx: 18, vy: 0 }));
const lower = add("curve", { parent: lips, vx: 0, vy: 4, turn: Math.PI, reach: 10 });
const line = add("stroke", { parent: mouth, thickness: 5.5, cap: 1, join: 1 });
add("solid", { parent: line, solid: "#3a1226" });
solid(mouth, "#3a1226");
add("clipping", { parent: tongue.shape, source: mouth });

const cheeks = [-1, 1].map((side) => {
  const c = round(face, 50 * side, 18, 42, 42, { scaleY: 0.72 });
  return { shape: c.shape, stops: glow(c.shape, 0, 0, 21, [["#ff5d6ecc", 0], ["#ff5d6e00", 1]]) };
});

/* A tear, for the one face that needs it. */
const weep = node(face, 34, 6);
const tear = round(weep, 0, 0, 10, 13);
glow(tear.shape, -2, -3, 10, [["#ffffff", 0], ["#b9dcff", 0.6], ["#7fb4ff", 1]]);

/* The body: lit from the upper left, dark underneath, with light bounced back up off the table. */
const sheen = round(lungs, -28, -130, 54, 54, { rotation: -0.5, scaleY: 0.6 });
const sheenStops = glow(sheen.shape, 0, 0, 27, [["#ffffffb3", 0], ["#ffffff00", 1]]);
const body = add("shape", { parent: lungs });
const skin = add("path", { parent: body, closed: 1 });
const crown = add("curve", { parent: skin, vx: 0, vy: -152, turn: 0, reach: 43 });
const right = add("curve", { parent: skin, vx: 78, vy: -76, turn: Q, reach: 43 });
const foot = add("curve", { parent: skin, vx: 0, vy: 0, turn: Math.PI, reach: 43 });
const left = add("curve", { parent: skin, vx: -78, vy: -76, turn: -Q, reach: 43 });
const bodyStops = glow(body, -26, -112, 148, [["#ffd9ec", 0], ["#f7a3cf", 0.46], ["#cf5fa4", 0.9], ["#e07ab8", 1]]);

/* Rays, tucked in behind until there's a reason for them. */
const rays = node(lungs, 0, -84);
const RAYS = 11;
for (let i = 0; i < RAYS; i++) {
  const a = (i / RAYS) * Math.PI * 2;
  const ray = add("shape", { parent: rays, x: Math.sin(a) * 104, y: -Math.cos(a) * 104, rotation: a });
  add("rectangle", { parent: ray, w: 17, h: 30, corner: 8.5 });
  glow(ray, -3, -8, 24, [["#ffe27a", 0], ["#ffab1c", 0.75], ["#f78a12", 1]]);
}

const floor = node(0, W / 2, 247);
const ground = round(floor, 0, 0, 190, 190, { scaleY: 0.17 });
glow(ground.shape, 0, 0, 95, [["#2a1f4a73", 0], ["#2a1f4a33", 0.5], ["#2a1f4a00", 1]]);

/* The timelines. */

const kinds = {
  x: 13, y: 14, rotation: 15, scaleX: 16, scaleY: 17, opacity: 18, w: 20, h: 21, vx: 24, vy: 25, reach: 83, solid: 37, stop: 38,
} as const;
type Kind = keyof typeof kinds;
type Key = [frame: number, value: number | string, ease?: number];
let timelines = 0;
/** Everything that changes, as [object, property, keys]. A single value is held. */
function timeline(title: string, frames: number, loop: 0 | 1 | 2, changes: [number, Kind, number | string | Key[]][]) {
  put("animation", { title, fps: 60, duration: frames, loop });
  for (const [object, kind, keys] of changes) {
    put("keyed", { object });
    put("property", { property: kinds[kind] });
    for (const [frame, v, ease] of Array.isArray(keys) ? keys : [[0, keys] as Key]) {
      put(typeof v === "string" ? "color" : "double", { frame, ...(ease === undefined ? { easing: 1 } : { easing: 2, ease }), ...(typeof v === "string" ? { tint: v } : { value: v }) });
    }
  }
  return timelines++;
}

/** One whole face. */
interface Face {
  crown: [y: number, reach: number]; side: [x: number, y: number, reach: number]; foot: number;
  face: number; eye: [w: number, h: number]; lid: number; brow: [y: number, tilt: number, x: number];
  mouth: [corner: number, cornerY: number, upper: number, lower: number, reach: number, lowReach: number]; tongue: number;
  skin: [string, string, string, string]; cheek: string; ray: [size: number, opacity: number]; tear: number; sheen: [x: number, y: number]; shadow: [w: number, opacity: number]; lift: number;
}
const look = (title: string, f: Face) => timeline(title, 1, 0, [
  [crown, "vy", f.crown[0]], [crown, "reach", f.crown[1]],
  ...[[right, 1], [left, -1]].flatMap(([v, s]): [number, Kind, number][] => [[v, "vx", f.side[0] * s], [v, "vy", f.side[1]], [v, "reach", f.side[2]]]),
  [foot, "reach", f.foot],
  [face, "scaleX", 1], [eyes, "y", f.face - 8], [mouth, "y", f.face + 26],
  ...eye.flatMap((e): [number, Kind, number | string][] => [
    [e.ball, "w", f.eye[0]], [e.ball, "h", f.eye[1]], [e.lid, "y", f.lid],
  ]),
  ...brow.flatMap((b, i): [number, Kind, number][] => [[b.shape, "y", f.face + f.brow[0]], [b.shape, "x", f.brow[2] * (i ? 1 : -1)], [b.shape, "rotation", f.brow[1] * (i ? 1 : -1)]]),
  ...corners.flatMap((c, i): [number, Kind, number][] => [[c, "vx", f.mouth[0] * (i ? 1 : -1)], [c, "vy", f.mouth[1]]]),
  [upper, "vy", f.mouth[2]], [upper, "reach", f.mouth[4]], [lower, "vy", f.mouth[3]], [lower, "reach", f.mouth[5]],
  [tongue.shape, "y", f.tongue],
  ...f.skin.map((c, i): [number, Kind, string] => [bodyStops[i], "stop", c]),
  ...cheeks.flatMap((c, i): [number, Kind, number | string][] => [[c.stops[0], "stop", f.cheek], [c.shape, "y", f.face + 18], [c.shape, "x", (i ? 1 : -1) * 50]]),
  [rays, "scaleX", f.ray[0]], [rays, "scaleY", f.ray[0]], [rays, "opacity", f.ray[1]],
  [weep, "opacity", f.tear], [weep, "y", f.face + 8],
  [sheen.shape, "x", f.sheen[0]], [sheen.shape, "y", f.sheen[1]],
  [floor, "scaleX", f.shadow[0] / 190], [floor, "opacity", f.shadow[1]], [lungs, "y", f.lift],
]);

const sad = look("Sad", {
  crown: [-112, 34], side: [94, -40, 40], foot: 74, face: 32, eye: [19, 23], lid: -2, brow: [-32, 0.42, 28],
  mouth: [17, 9, -4, -2, 12, 10], tongue: 90,
  skin: ["#c3d4ff", "#7f9bf7", "#4456c9", "#6274e0"], cheek: "#5a6fe066", ray: [0.3, 0], tear: 1, sheen: [-30, -92], shadow: [244, 1], lift: 0,
});
const fine = look("Fine", {
  crown: [-150, 43], side: [78, -75, 43], foot: 44, face: 0, eye: [21, 27], lid: -26, brow: [-37, 0.04, 31],
  mouth: [15, 0, 1, 4, 8, 8], tongue: 84,
  skin: ["#ffdfef", "#f9aad2", "#cc62a8", "#e58bc3"], cheek: "#ff5d8a99", ray: [0.5, 0], tear: 0, sheen: [-30, -124], shadow: [196, 0.9], lift: 0,
});
const joy = look("Joy", {
  crown: [-164, 45], side: [81, -83, 46], foot: 46, face: -6, eye: [23, 30], lid: -30, brow: [-46, 0.14, 33],
  mouth: [33, -4, 2, 38, 18, 24], tongue: 62,
  skin: ["#fff3b0", "#ffd23e", "#f59a16", "#ffb836"], cheek: "#ff5d4ecc", ray: [1, 1], tear: 0, sheen: [-32, -138], shadow: [150, 0.62], lift: -18,
});
const west = timeline("Look left", 1, 0, [[face, "x", -12]]);
const east = timeline("Look right", 1, 0, [[face, "x", 12]]);
const north = timeline("Look up", 1, 0, [[face, "y", -92]]);
const south = timeline("Look down", 1, 0, [[face, "y", -76]]);
const blink = timeline("Blink", 234, 1, [[eyes, "scaleY", [[0, 1], [112, 1, softly], [117, 0.06, softly], [123, 1], [204, 1, softly], [208, 0.06, softly], [213, 1, softly], [217, 0.06, softly], [223, 1]]]]);
const alive = timeline("Alive", 360, 1, [
  [lungs, "scaleY", [[0, 1, softly], [60, 1.022, softly], [120, 1, softly], [180, 1.022, softly], [240, 1, softly], [300, 1.022, softly], [360, 1]]],
  [lungs, "scaleX", [[0, 1, softly], [60, 0.988, softly], [120, 1, softly], [180, 0.988, softly], [240, 1, softly], [300, 0.988, softly], [360, 1]]],
  [rays, "rotation", [[0, 0], [360, (Math.PI * 2) / RAYS]]],
  [tear.shape, "y", [[0, 0, inward], [70, 58], [71, 0], [180, 0, inward], [250, 58], [251, 0], [360, 0]]],
  [tear.shape, "scaleY", [[0, 0.2, outward], [24, 1], [70, 1.25], [71, 0.2], [180, 0.2, outward], [204, 1], [250, 1.25], [251, 0.2]]],
  [tear.shape, "opacity", [[0, 0, outward], [16, 1], [58, 1], [70, 0], [180, 0, outward], [196, 1], [238, 1], [250, 0], [360, 0]]],
]);
const still = timeline("Still", 1, 0, []);
/** Down first, then up. */
const leap = timeline("Hop", 66, 0, [
  [hop, "scaleY", [[0, 1, softly], [9, 0.78, outward], [18, 1.14, softly], [30, 1, inward], [40, 1.08], [42, 0.8, softly], [51, 1.06, softly], [59, 0.98, softly], [66, 1]]],
  [hop, "scaleX", [[0, 1, softly], [9, 1.16, outward], [18, 0.9, softly], [30, 1, inward], [40, 0.95], [42, 1.14, softly], [51, 0.96, softly], [59, 1.01, softly], [66, 1]]],
  [hop, "y", [[0, 246], [10, 246, outward], [26, 196, inward], [41, 246]]],
  [ground.shape, "scaleX", [[0, 1], [10, 1, outward], [26, 0.72, inward], [41, 1]]],
]);

/* The state machine: six layers, each in charge of something different. */

put("machine", { title: "Mood" });
put("number", { label: "mood", number: 50 });
put("number", { label: "x", number: 0 });
put("number", { label: "y", number: 0 });
put("trigger", { label: "hop" });

/** Straight into one state, and there it stays. */
function layer(label: string, state: () => void) {
  put("layer", { label });
  put("entry");
  put("transition", { to: 3 });
  put("any");
  put("exit");
  state();
}
const between = (by: number, stops: [clip: number, at: number][]) => () => {
  put("blend", { by });
  stops.forEach(([clip, at]) => put("blended", { clip, at }));
};
layer("Face", between(0, [[sad, 0], [fine, 50], [joy, 100]]));
layer("Across", between(1, [[west, -1], [east, 1]]));
layer("Up", between(2, [[north, -1], [south, 1]]));
layer("Blinking", () => put("plays", { plays: blink }));
layer("Breathing", () => put("plays", { plays: alive }));
put("layer", { label: "Hopping" });
put("entry");
put("transition", { to: 3 });
put("any");
put("transition", { to: 4 });
put("onTrigger", { when: 3 });
put("exit");
put("plays", { plays: still });
put("plays", { plays: leap });

const out = fileURLToPath(new URL("../public/mood.riv", import.meta.url));
writeFileSync(out, new Uint8Array(bytes));
console.log(`mood.riv: ${(bytes.length / 1024).toFixed(1)} KB`);
