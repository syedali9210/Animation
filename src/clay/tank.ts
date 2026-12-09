import { LIGHT } from "./light.ts";

/**
 * A tank of soda, the size of a window. A hundred points to the unit, from the bottom left.
 *
 *  0 time   1 one pixel   2-4 the flavor it was   5-7 the flavor it's turning   8 how far that's spread   9,10 where from
 *  11 how fizzy it is   12 how far that's risen   13 how deep it is   14 how bright   15 how big the tank's lamp has got
 *  16 on, twenty-nine of them: how far above that the top of it is, from one side to the other
 */
export const TANK = LIGHT + `
float crest(int i) { return u[16 + clamp(i, 0, 28)]; }
/* How far above flat it is. */
float wave(float x) {
  float f = clamp(x / 0.2, 0.0, 27.999);
  int i = int(f);
  f -= float(i);
  float a = crest(i - 1), b = crest(i), c = crest(i + 1), d = crest(i + 2);
  return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a)));
}
vec2 twirl(vec2 p) { return vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8); }
float cloud(vec2 p) {
  float s = 0.62 * noise(p);
  p = twirl(p) * 2.03 + vec2(3.1, 1.7);
  return s + 0.38 * noise(p);
}
/* One size of bubble: its edge, and the light on it. */
vec2 fizz(vec2 p, float size, float seed, float many) {
  float col = floor(p.x / size), fast = 0.7 + 0.6 * hash(vec2(col, seed));
  vec2 g = vec2(p.x / size - col, (p.y - u[12] * fast) / size * 0.4);
  float row = floor(g.y), a = hash(vec2(col * 1.37 + seed, row * 2.11)), b = hash(vec2(row * 1.91, col + seed * 3.0));
  if (a > many) return vec2(0.0);
  float r = size * mix(0.07, 0.19, b * b), soft = u[1] * 1.2;
  vec2 d = vec2((g.x - 0.5 - 0.3 * (b - 0.5) - 0.1 * sin(u[0] * 2.2 + a * 40.0)) * size, (fract(g.y) - 0.5) * size / 0.4);
  float l = length(d), k = l / r, in_ = smoothstep(r + soft, r - soft, l);
  return vec2(in_ * (pow(k, 4.0) * 0.8 + 0.12) * (0.55 + 0.45 * smoothstep(0.6, -0.8, d.y / r)), smoothstep(0.34, 0.06, length(d / r - vec2(-0.36, 0.42))) * in_);
}

vec4 surface(vec2 uv) {
  vec2 p = uv * vec2(5.6, 4.04);
  float t = u[0], px = u[1], rock = 0.011 * sin(p.x * 2.9 + t * 1.6) + 0.007 * sin(p.x * 6.1 - t * 2.2);
  float w = wave(p.x), slope = (wave(p.x + 0.03) - wave(p.x - 0.03)) / 0.06, top = u[13] + w + rock;
  float d = (p.y - top) / sqrt(1.0 + slope * slope);
  /* You're looking down on it, only just, so there's a far side. It's calmer over there. */
  float far = u[13] + 0.115 + 0.45 * wave(p.x * 0.97 + 0.084) + 0.008 * sin(p.x * 4.3 - t * 1.3 + 2.0), lid = p.y - far;

  vec2 to = p - vec2(u[9], u[10]);
  float got = smoothstep(0.05, -0.05, length(to) - u[8] + 0.12 * (noise(p * 3.0 + vec2(0.0, t)) - 0.5)) * step(0.001, u[8]);
  vec3 hue = mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), got), white = vec3(1.0, 0.95, 0.88);
  float lamp = bell((p.x - 2.8) / (2.0 + u[15])), deep = max(-d, 0.0);

  /* Empty, it's a dark room with a light on somewhere underneath. */
  vec3 c = vec3(0.0052, 0.005, 0.0052) * (1.0 + 0.7 * uv.y) + hue * u[14] * (0.085 * exp(-max(p.y - u[13], 0.0) * 1.35) + 0.05 * exp(-max(d, 0.0) * 5.0)) * (0.3 + 0.7 * lamp);

  /* The top of it, from above. */
  float on = ink(lid, px * 2.0) * ink(-d, px * 2.0);
  if (on > 0.0) {
    float way = clamp((p.y - top) / max(far - top, 0.01), 0.0, 1.0), gleam = smoothstep(0.35, 1.0, noise(vec2(p.x * 2.6 + slope * 6.0 + t * 0.35, way * 2.2 - t * 0.5)));
    vec3 s = hue * u[14] * (0.16 + 0.3 * lamp * way + 0.5 * gleam * lamp) + white * 0.22 * gleam * gleam * lamp;
    c = mix(c, s, on);
  }
  c += (hue * 0.5 + white * 0.1) * u[14] * bell(lid / 0.007) * step(0.0, d) * (0.15 + 0.6 * lamp);

  float in_ = ink(d, px * 2.0);
  if (in_ > 0.0) {
    /* It hangs in pleats, like everything else here. */
    float sway = 0.1 * sin(p.y * 0.7 + t * 0.2) + 0.5 * slope * exp(-deep * 2.0), low = smoothstep(0.0, 1.7, deep);
    float pleat = 0.62 * cos((p.x + sway) * 15.3 + 0.4) + 0.38 * cos((p.x + sway * 0.7) * 33.7 + 1.9);
    float liquid = cloud(vec2(p.x * 0.55 + t * 0.03, p.y * 0.4 - t * 0.07));
    float lit = 0.05 + (0.28 + 0.6 * liquid) * exp(-deep * (1.15 - 0.45 * lamp)) * (0.4 + 0.75 * lamp);
    lit *= max(1.0 + low * pleat * 0.5, 0.0);
    /* Where the light gets in, and where it pools. */
    lit += 0.55 * exp(-deep * 9.0) * (0.4 + 0.6 * lamp) * (0.75 + 0.5 * liquid) + 0.3 * exp(-p.y * 5.5) * (0.25 + lamp);
    lit *= 0.82 + 0.18 * smoothstep(0.0, 0.25, min(p.x, 5.6 - p.x));
    vec3 s = hue * lit * u[14];
    vec2 b = fizz(p, 0.34, 1.0, 0.34 * u[11]) + fizz(p + vec2(0.13, 0.4), 0.2, 5.0, 0.26 * u[11]);
    float see = smoothstep(0.03, 0.4, lit) * smoothstep(0.0, 0.06, deep);
    s = mix(s, s * 1.25 + hue * 0.2 + vec3(0.1), b.x * see) + vec3(1.0) * b.y * see;
    c = mix(c, s, in_);
  }
  /* Its lip. */
  c += (hue * 0.7 + white * 0.55) * u[14] * bell(d / 0.009) * (0.2 + 0.8 * lamp);

  /* And it's behind glass. */
  float side = min(p.x, 5.6 - p.x);
  c += white * (0.03 * bell((side - 0.07) / 0.02) + 0.012 * bell((side - 0.13) / 0.05)) * (0.4 + uv.y);
  return vec4(clamp(film(c, p), 0.0, 1.0), 1.0);
}
`;
