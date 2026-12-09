import { CAN } from "./can.ts";
import { CAP } from "./cap.ts";
import { CITY } from "./city.ts";
import { FOIL } from "./foil.ts";
import { GIFT } from "./gift.ts";
import { GLASSES } from "./glasses.ts";
import { GRILLE } from "./grille.ts";
import { KEY } from "./key.ts";
import { LOCK } from "./lock.ts";
import { MERCURY } from "./mercury.ts";
import { PANE } from "./pane.ts";
import { PAYMENT } from "./payment.ts";
import { PIGGY } from "./piggy.ts";
import { SPROUT } from "./sprout.ts";
import { SODA, WALLPAPER } from "./soda.ts";
import { SHAPES, STUDIO } from "./studio.ts";
import { TANK } from "./tank.ts";
import { TOASTER } from "./toaster.ts";

export const MODELS = { gift: GIFT, piggy: PIGGY, toaster: TOASTER, sprout: SPROUT };
export type Model = keyof typeof MODELS;
/** Not modelled, only painted. */
export const FACES = { foil: FOIL, mercury: MERCURY, soda: SODA, wallpaper: WALLPAPER, glasses: GLASSES, tank: TANK, city: CITY, grille: GRILLE, pane: PANE };
export type Face = keyof typeof FACES;
/** Painted with a picture in hand, which it can `look` at any part of. How much it covers, in points. */
export const LENSES = {
  payment: { source: PAYMENT, room: [360, 783] },
  cap: { source: CAP, room: [300, 300] },
  lock: { source: LOCK, room: [340, 340] },
  can: { source: CAN, room: [150, 190] },
  key: { source: KEY, room: [132, 132] },
} as const;
export type Lens = keyof typeof LENSES;
/** How many numbers pose a model, at most. */
export const POSE = 48;
/** The picture reaches past the piece's own 360 by 240, so nothing is cut off mid-flight. In points. */
export const PHOTO = { w: 480, h: 440 };

/**
 * Every loop starts at ZERO, which is always 0, but only once the shader runs. Told the count up front, the DirectX
 * compiler Chrome uses on Windows writes the body out once per turn, and a clay figure takes many seconds to compile.
 */
const ZERO = "#define ZERO min(int(u_res.x), 0)";
const source = (m: Model) => SHAPES + MODELS[m] + STUDIO;

export const fragment = (m: Model) => `#version 300 es
precision highp float;
#define atan2(y, x) atan(y, x)
uniform vec2 u_res;
${ZERO}
uniform float u[${POSE}];
out vec4 color;
${source(m)}
void main() {
  vec2 at = (gl_FragCoord.xy / u_res - 0.5) * vec2(${PHOTO.w}.0, ${PHOTO.h}.0) / 100.0;
  color = exposure(at, ${PHOTO.h}.0 / 100.0 / u_res.y);
}`;

export const painted = (f: Face) => `#version 300 es
precision highp float;
#define atan2(y, x) atan(y, x)
uniform vec2 u_res;
${ZERO}
uniform float u[${POSE}];
out vec4 color;
${FACES[f]}
void main() { color = surface(gl_FragCoord.xy / u_res); }`;

export const bent = (l: Lens) => `#version 300 es
precision highp float;
#define atan2(y, x) atan(y, x)
uniform vec2 u_res;
${ZERO}
uniform float u[${POSE}];
uniform sampler2D u_image;
out vec4 color;
vec4 look(vec2 at) { return texture(u_image, at * 100.0 / vec2(${LENSES[l].room.join(".0, ")}.0) + 0.5); }
${LENSES[l].source}
void main() { color = surface((gl_FragCoord.xy / u_res - 0.5) * vec2(${LENSES[l].room.join(".0, ")}.0) / 100.0); }`;

/** The same lines, for SwiftUI. Metal has no global uniforms, so each model becomes a struct that carries its own. */
export const metal = () => `// Generated from src/clay by \`npm run metal\`. Change it there.
#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

#define vec2 float2
#define vec3 float3
#define vec4 float4
#define ZERO 0
${(Object.keys(MODELS) as Model[]).map((m) => `
struct Clay_${m} {
  device const float *u;
${source(m)}
};
#undef LOOK
#undef MIDDLE
#undef HALF
#undef DENT
#undef SHADOW
#undef INK
#undef FLOOR
#undef AWAY
#undef LIGHT

[[ stitchable ]] half4 clay_${m}(float2 point, half4, float2 size, float pixel, device const float *u, int) {
  Clay_${m} clay { u };
  float2 at = (point / size - 0.5) * float2(${PHOTO.w}.0, -${PHOTO.h}.0) / 100.0;
  return half4(clay.exposure(at, ${PHOTO.h}.0 / 100.0 / size.y * pixel));
}`).join("\n")}
${(Object.keys(FACES) as Face[]).map((f) => `
struct Face_${f} {
  device const float *u;
${FACES[f]}
};
[[ stitchable ]] half4 face_${f}(float2 point, half4, float2 size, device const float *u, int) {
  Face_${f} face { u };
  return half4(face.surface(float2(point.x / size.x, 1.0 - point.y / size.y)));
}`).join("\n")}
${(Object.keys(LENSES) as Lens[]).map((l) => `
struct Lens_${l} {
  device const float *u;
  SwiftUI::Layer layer;
  float2 size;
  vec4 look(vec2 at) { return vec4(layer.sample((at * float2(1.0, -1.0) * 100.0 / float2(${LENSES[l].room.join(".0, ")}.0) + 0.5) * size)); }
${LENSES[l].source}
};
[[ stitchable ]] half4 lens_${l}(float2 point, SwiftUI::Layer layer, float2 size, device const float *u, int) {
  Lens_${l} lens { u, layer, size };
  return half4(lens.surface((point / size - 0.5) * float2(${LENSES[l].room[0]}.0, -${LENSES[l].room[1]}.0) / 100.0));
}`).join("\n")}
`;
