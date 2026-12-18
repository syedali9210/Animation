import { FILM } from "./film.ts";
import { GOLD } from "./gold.ts";

/** GLSL bodies. The same strings run on the stage and are printed in the Code tab. */

export const NOISE = `float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

export const WAVES = `vec3 waves(vec2 uv, float t) {
  vec2 p = uv * 2.0 - 1.0;
  p += u_pointer * 0.15;
  for (float i = 1.0; i < 5.0; i++) {
    p += u_amplitude / i * sin(i * u_frequency * p.yx + t + vec2(i, i * 2.4));
  }
  float band = 0.5 + 0.5 * sin(p.x * 1.6 + p.y * 2.2);
  float ridge = pow(0.5 + 0.5 * cos(p.x * 2.4 - p.y), 3.0);
  vec3 c = mix(u_colorA, u_colorB, smoothstep(0.1, 0.95, band));
  c = mix(c * 0.16, c, smoothstep(0.0, 0.8, band * 0.7 + ridge * 0.5));
  return c + ridge * ridge * 0.22;
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform vec2 u_res;
uniform float u_t;
`;

export const VERT = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = {
  film: `${HEAD}
${FILM}`,

  gold: `${HEAD}
${GOLD}`,

  waves: `${HEAD}
uniform float u_frequency, u_amplitude, u_grain;
uniform vec2 u_pointer;
uniform vec3 u_colorA, u_colorB;
${NOISE}
${WAVES}
void main() {
  vec3 c = waves(uv, u_t);
  c += (hash(floor(uv * u_res * 0.75) + fract(u_t * 7.0)) - 0.5) * u_grain;
  o = vec4(c, 1.0);
}`,

  ring: `${HEAD}
uniform float u_level, u_thickness, u_glow;
uniform vec3 u_colorA, u_colorB;
float wob(float a, float k, float s) {
  return sin(a * 2.0 + u_t * s + k) * 0.6 + sin(a * 3.0 - u_t * s * 1.3 + k * 2.0) * 0.4;
}
void main() {
  vec2 p = (uv * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0);
  float a = atan(p.y, p.x), r = length(p);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float k = float(i) * 2.1;
    float radius = 0.52 + wob(a, k, 1.0 + float(i) * 0.25) * (0.018 + u_level * 0.085);
    float d = abs(r - radius);
    float line = u_thickness * 0.006 / (d + 0.0025);
    float halo = exp(-d * (26.0 - u_glow * 20.0)) * u_glow * (0.35 + u_level * 0.55);
    float mixer = 0.5 + 0.5 * sin(a + u_t * 0.5 + k);
    vec3 tint = mix(u_colorA, u_colorB, mixer);
    c += tint * (pow(line, 1.5) * 0.32 + halo * 0.42);
  }
  c = 1.0 - exp(-c * 1.25);
  o = vec4(c, max(c.r, max(c.g, c.b)));
}`,

  pixels: `${HEAD}
uniform float u_cells, u_progress, u_scatter, u_soft, u_seed;
${NOISE}
float vnoise(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(vec2(i, u_seed)), hash(vec2(i + 1.0, u_seed)), f);
}
vec3 scene(vec2 p) {
  float s = hash(vec2(u_seed, 3.7));
  vec3 hi = mix(vec3(0.16, 0.20, 0.42), vec3(0.34, 0.16, 0.34), s);
  vec3 lo = mix(vec3(0.98, 0.72, 0.52), vec3(0.99, 0.80, 0.62), s);
  vec3 c = mix(lo, hi, smoothstep(0.25, 1.0, p.y));
  vec2 sun = vec2(0.28 + 0.44 * hash(vec2(u_seed, 9.1)), 0.56 + 0.12 * s);
  float d = length((p - sun) * vec2(1.5, 1.0));
  c = mix(c, vec3(1.0, 0.93, 0.82), smoothstep(0.112, 0.106, d));
  c += vec3(1.0, 0.6, 0.35) * exp(-d * 5.0) * 0.3;
  for (float i = 0.0; i < 4.0; i++) {
    float h = 0.47 - i * 0.105
      + (vnoise(p.x * (2.6 + i * 1.3) + i * 17.0) - 0.5) * 0.27
      + (vnoise(p.x * (9.0 + i * 5.0) + i * 31.0) - 0.5) * 0.055;
    vec3 hill = mix(vec3(0.62, 0.42, 0.50), vec3(0.06, 0.08, 0.15), (i + 0.6) / 4.0);
    c = mix(c, hill, smoothstep(0.004, -0.004, p.y - h));
  }
  return c;
}
void main() {
  vec2 grid = vec2(u_cells, floor(u_cells * u_res.y / u_res.x + 0.5));
  vec2 cell = floor(uv * grid), mid = (cell + 0.5) / grid;
  float order = mix(0.6 * (1.0 - mid.y) + 0.4 * mid.x, hash(cell + u_seed), u_scatter);
  float span = 0.2 + u_soft * 0.5;
  float a = u_progress * (1.0 + span * 2.0) - order;
  float colour = smoothstep(0.0, span, a), sharp = smoothstep(span, span * 2.0, a);
  float n = hash(cell + 7.0);
  float sweep = 0.5 + 0.5 * sin(u_t * 2.2 - (mid.x + mid.y) * 7.0 + n * 3.0);
  vec3 wait = vec3(0.085 + 0.13 * sweep * sweep * n);
  vec2 gap = abs(fract(uv * grid) - 0.5);
  wait *= 1.0 - smoothstep(0.43, 0.5, max(gap.x, gap.y)) * 0.65;
  vec3 c = mix(wait, scene(mid), colour);
  o = vec4(mix(c, scene(uv), sharp), 1.0);
}`,
} as const;

export type ShaderId = keyof typeof FRAG;
