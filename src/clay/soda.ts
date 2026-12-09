import { LIGHT } from "./light.ts";

/**
 * The light every screen's in. It's soda, with a lamp behind it: bright at the top, and black by the time it gets to your thumb.
 *
 *  0 time   1 one pixel   2-4 the flavor it was   5-7 the flavor it's turning   8 how far that's spread   9,10 where from
 *  11 how far down the light gets   12 how much of it there is   13 how deep the pleats are   14 how fizzy it is   15 how far that's risen
 *  16,17 where the lamp is   18 how big   19 how bright   20 the sunburst   21 how far that's turned   22 how far the ripples have got   23 how strong they are
 */
export const SODA = LIGHT + `
vec2 twirl(vec2 p) { return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }
float cloud(vec2 p) {
  float s = 0.62 * noise(p);
  p = twirl(p) * 2.03 + vec2(3.1, 1.7);
  return s + 0.38 * noise(p);
}
/* One size of bubble: its edge, and the light on it. */
vec2 fizz(vec2 p, float size, float seed, float many) {
  float col = floor(p.x / size), fast = 0.7 + 0.6 * hash(vec2(col, seed));
  vec2 g = vec2(p.x / size - col, (p.y - u[15] * fast) / size * 0.3);
  float row = floor(g.y), a = hash(vec2(col * 1.37 + seed, row * 2.11)), b = hash(vec2(row * 1.91, col + seed * 3.0));
  if (a > many) return vec2(0.0);
  float r = size * mix(0.07, 0.17, b * b), soft = u[1] * 1.2;
  vec2 d = vec2((g.x - 0.5 - 0.3 * (b - 0.5) - 0.1 * sin(u[0] * 2.2 + a * 40.0)) * size, (fract(g.y) - 0.5) * size / 0.3);
  float l = length(d), k = l / r, in_ = smoothstep(r + soft, r - soft, l);
  return vec2(in_ * (pow(k, 4.0) * 0.8 + 0.12) * (0.55 + 0.45 * smoothstep(0.6, -0.8, d.y / r)), smoothstep(0.34, 0.06, length(d / r - vec2(-0.36, 0.42))) * in_);
}

vec4 surface(vec2 uv) {
  vec2 p = (uv - vec2(0.5)) * vec2(3.6, 7.83), lamp = vec2(u[16], u[17]);
  float t = u[0], down = 3.915 - p.y, low = smoothstep(0.2, 4.4, down);

  /* It hangs in pleats, like the curtain on a stage. The further down, the deeper they are. */
  float sway = 0.12 * sin(p.y * 0.55 + t * 0.16) + 0.05 * sin(p.y * 1.3 - t * 0.21);
  float pleat = 0.62 * cos((p.x + sway) * 15.3 + 0.4) + 0.38 * cos((p.x + sway * 0.7) * 33.7 + 1.9);
  float ridge = u[13] * low * pleat;

  float fall = smoothstep(u[11], 0.0, down - ridge * 0.34), off = length((p - lamp - vec2(0.0, ridge * 0.16)) / u[18]);
  float liquid = cloud(vec2(p.x * 0.5 + t * 0.03, p.y * 0.34 - t * 0.06));
  float lit = u[12] * fall * fall * (0.2 + 0.46 * liquid) + u[19] * exp(-off * off) * (0.8 + 0.4 * liquid);
  lit *= max(1.0 + ridge * 0.46, 0.0) * (1.0 - 0.05 * p.x * p.x);

  /* A crown's got twenty-one teeth, so it's got twenty-one rays. */
  vec2 to = p - vec2(u[9], u[10]);
  float far = length(to), teeth = cos(atan2(to.y, to.x) * 21.0 + u[21]);
  if (u[20] > 0.002) lit *= 1.0 + u[20] * smoothstep(0.5, 1.6, far) * (smoothstep(-0.16, 0.16, teeth) * 1.2 - 0.75);

  /* The next flavor gets in from wherever you spilled it. */
  float edge = far - u[8] - 0.04 * teeth * min(u[8], 1.0), got = smoothstep(0.03, -0.03, edge) * step(0.001, u[8]);
  vec3 hue = mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), got), c = hue * lit;

  /* And rings, going out, the shape of the thing that made them. */
  if (u[23] > 0.002) {
    float way = far - 0.04 * teeth, rings = 0.0;
    for (int i = ZERO; i < 4; i++) {
      float at = u[22] - float(i) * 0.55;
      if (at > 0.0) rings += smoothstep(at + u[1], at - u[1], way) * (0.25 + 0.75 * smoothstep(at - 0.7, at, way)) * smoothstep(5.5, 0.4, at) * (1.0 - float(i) * 0.2);
    }
    c += hue * rings * u[23] * (0.25 + 0.75 * fall);
  }

  /* Bubbles only show where there's light to catch. */
  if (u[14] > 0.002) {
    vec2 b = fizz(p, 0.42, 1.0, 0.3 * u[14]) + fizz(p + vec2(0.13, 0.4), 0.26, 5.0, 0.24 * u[14]);
    float see = smoothstep(0.05, 0.7, lit);
    c = mix(c, c * 1.25 + hue * 0.2 + vec3(0.1), b.x * see) + vec3(1.1) * b.y * see;
  }
  return vec4(clamp(film(c, p), 0.0, 1.0), 1.0);
}
`;

/** The same, on something wider than it's tall. */
export const WALLPAPER = SODA.replace("vec2(3.6, 7.83)", "vec2(8.0, 5.0)").replace("3.915", "2.5").replace("0.05 * p.x * p.x", "0.014 * p.x * p.x");
