import { LIGHT } from "./light.ts";

/**
 * Up to six glasses of soda on a bar, with a lamp behind them. A hundred points to the unit, y up.
 *
 *  0 time   1 one pixel   2 how wide a glass is, from the middle   3 how tall   4 where the bar is   5 how bright the lamp is   6 how far the bubbles have risen
 *  7 how far up in the air they're being held
 *  8 on, six to a glass:  where it's standing   whether it's there   how full it is   which way the top of it's leaning   whether they've paid   how far it's tipped
 */
export const GLASSES = LIGHT + `
vec2 turn(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
float oval(vec2 p, vec2 r) {
  float a = length(p / r), b = length(p / (r * r));
  return a * (a - 1.0) / max(b, 0.0001);
}
/* One size of bubble: its edge, and the light on it. */
vec2 fizz(vec2 p, float size, float seed, float many) {
  float col = floor(p.x / size), fast = 0.7 + 0.6 * hash(vec2(col, seed));
  vec2 g = vec2(p.x / size - col, (p.y - u[6] * fast) / size * 0.4);
  float row = floor(g.y), a = hash(vec2(col * 1.37 + seed, row * 2.11)), b = hash(vec2(row * 1.91, col + seed * 3.0));
  if (a > many) return vec2(0.0);
  float r = size * mix(0.1, 0.22, b * b), soft = u[1] * 1.2;
  vec2 d = vec2((g.x - 0.5 - 0.3 * (b - 0.5) - 0.1 * sin(u[0] * 2.2 + a * 40.0)) * size, (fract(g.y) - 0.5) * size / 0.4);
  float l = length(d), in_ = smoothstep(r + soft, r - soft, l);
  return vec2(in_ * pow(l / r, 3.0), smoothstep(0.4, 0.06, length(d / r - vec2(-0.36, 0.42))) * in_);
}
/* What's behind the glass, at an angle: a lamp in the middle, the curtain it's shining on, and a light either side. */
float room(float a, float y) {
  float lamp = 1.9 * bell(a / 0.62) * (0.5 + 0.5 * bell((y - 1.0) / 0.9)) * (1.0 + 0.16 * cos(a * 17.0 + 1.0));
  return (0.1 + lamp + 1.7 * bell((a + 1.0) / 0.12) + 0.8 * bell((a - 0.98) / 0.08)) * u[5];
}
/* What's left of white light, after that much soda. */
vec3 drunk(float much, float paid) { return exp(-mix(vec3(0.0, 1.95, 4.4), vec3(3.1, 0.3, 2.3), paid) * much); }

/* One glass, standing on nothing: the light coming through it, and how much of what's behind it stops. */
vec4 glass(vec2 q, float full, float lean, float paid, float seed) {
  float W = u[2], H = u[3], px = u[1], e = 0.17;
  float up = clamp(q.y / H, 0.0, 1.0), w = W * mix(0.82, 1.0, up), foot = W * 0.82;
  float under = -e * foot * sqrt(max(1.0 - q.x * q.x / (foot * foot), 0.0)), over = H + e * W * sqrt(max(1.0 - q.x * q.x / (W * W), 0.0));
  float there = ink(max(abs(q.x) - w, max(under - q.y, q.y - over)), px * 2.0);
  if (there <= 0.0) return vec4(0.0);
  float nx = clamp(q.x / w, -1.0, 1.0), face = sqrt(max(1.0 - nx * nx, 0.0)), glance = pow(1.0 - face, 4.0);

  /* Empty, it's only edges. */
  vec3 c = vec3(0.2) * glance * (0.35 + 0.65 * step(nx, 0.0));
  float stops = 0.03 + 0.5 * glance;

  float thick = 0.036, base = 0.2, wi = w - thick, ni = clamp(q.x / wi, -1.0, 1.0), arc = sqrt(max(1.0 - ni * ni, 0.0)), any = smoothstep(0.0, 0.03, full);
  float level = base + full * (H - base - 0.2), rx = W * mix(0.82, 1.0, level / H) - thick, ry = e * rx, deep = base - e * wi * arc;
  float high = q.y - level - lean * q.x, front = -ry * sqrt(max(1.0 - q.x * q.x / (rx * rx), 0.0)), lid = oval(vec2(q.x, high), vec2(rx, ry));
  float inside = ink(abs(q.x) - wi, px * 2.0), wet = inside * ink(high - front, px * 2.0) * ink(deep - q.y, px * 2.0) * any, top = ink(lid, px * 2.0) * any;
  /* Whatever they've paid with gets in at the top, and sinks. */
  float got = smoothstep(-0.2, 0.2, q.y - mix(level + 0.5, base - 0.5, paid) + 0.36 * (noise(vec2(q.x * 6.0 + seed, q.y * 2.6 - u[0] * 0.4)) - 0.5));

  /* A glass of anything is a lens, so you see the lamp squeezed into the middle and the corners of the room at the edges. */
  float bend = asin(ni) - asin(ni / 1.33), way = 2.0 * sqrt(max(1.0 - ni * ni / 1.77, 0.0)) * wi / W;

  /* Ice isn't soda, so the light gets through it with more of its color left. */
  float bob = 0.014 * sin(u[0] * 1.7 + seed * 3.0), cold = 0.0, edge = 0.0, gleam = 0.0;
  if (full > 0.16) {
    vec2 one = turn(q - vec2(-0.3 * wi, level - 0.03 + bob - 0.3 * wi * lean), 0.5 + seed + lean * 0.7), two = turn(q - vec2(0.34 * wi, level - 0.12 - bob + 0.34 * wi * lean), -0.3 + seed * 2.3 + lean * 0.7);
    float s1 = W * 0.36, s2 = W * 0.33, d1 = slab(one, vec2(s1), s1 * 0.34), d2 = slab(two, vec2(s2), s2 * 0.34), k = smoothstep(0.16, 0.24, full);
    cold = max(0.62 * ink(d2, px * 2.0) * (0.75 + 0.25 * step(two.x + two.y * 0.4, 0.02)), 0.8 * ink(d1, px * 2.0) * (0.75 + 0.25 * step(one.x * 0.5 + one.y, 0.03))) * k;
    edge = max(ink(d2, px * 2.0) * bell((d2 + 0.016) / 0.016), ink(d1, px * 2.0) * bell((d1 + 0.016) / 0.016)) * k;
    gleam = (bell((d1 + 0.034) / 0.01) * smoothstep(0.0, 0.1, one.y - one.x * 0.4) * ink(d1, px * 2.0) + 0.6 * bell((d2 + 0.034) / 0.01) * smoothstep(0.0, 0.1, two.y - two.x * 0.3) * ink(d2, px * 2.0)) * k;
  }
  if (wet > 0.0) {
    vec2 b = fizz(q + vec2(seed, seed * 3.0), 0.12, seed, 0.34) + fizz(q + vec2(seed * 2.0, 0.3), 0.075, seed + 4.0, 0.3);
    float yn = clamp((q.y - deep) / max(level - deep, 0.05), 0.0, 1.0);
    vec3 s = room(bend * 2.0, q.y) * drunk(way * (1.0 - cold * 0.6), got) * (0.3 + 0.95 * smoothstep(0.0, 1.0, yn)) * 1.6;
    /* It pools in the bottom, where the glass is thickest. */
    s += drunk(way * 0.8, got) * u[5] * arc * (0.9 * bell((q.y - deep - 0.02) / 0.035) + 0.5 * bell((q.y - deep) / 0.16));
    s *= 1.0 - 0.45 * edge;
    s = mix(s, s * 0.5, b.x * 0.6) + drunk(0.7, got) * (1.2 * b.y + 0.5 * gleam);
    c = mix(c, s, wet);
    stops = mix(stops, 1.0, wet);
  }
  if (top > 0.0) {
    vec3 s = drunk(1.15 - cold * 0.5, got) * u[5] * (0.34 + 0.5 * smoothstep(-ry, ry, high) + 0.5 * bell(q.x / (rx * 0.6)) * smoothstep(-0.2 * ry, ry, high)) * (1.0 - 0.4 * edge) + drunk(0.5, got) * gleam * 0.9;
    c = mix(c, s, top);
    stops = mix(stops, 1.0, top);
  }
  /* Where the soda climbs the glass a little, all the way round. */
  c += drunk(0.55, got) * u[5] * any * inside * (high < 0.0 ? 0.8 : 1.1) * bell(lid / 0.008) * (0.4 + 0.6 * bell((ni + 0.35) / 0.5));

  /* The foot's solid, so it catches everything. */
  float solid_ = mix(smoothstep(base, base - 0.16, q.y), ink(q.y - deep, px * 2.0), inside);
  if (solid_ > 0.0) {
    float yf = (q.y - under) / max(deep - under, 0.02);
    vec3 f = drunk(0.9, paid) * u[5] * any * (0.05 + face * (0.55 * bell((yf - 0.8) / 0.22) + 0.85 * bell((yf - 0.28) / 0.13) * bell(nx / 0.75)));
    f += vec3(0.5) * (0.5 * bell((yf - 0.09) / 0.05) * (0.15 + bell((nx + 0.45) / 0.35)) + glance * 0.4);
    c = mix(c, f, solid_);
    stops = mix(stops, mix(0.2, 0.9, any), solid_);
  }

  /* What the glass itself reflects: a window on the left, and what's left of it on the right. */
  float tall = smoothstep(0.06, 0.4, q.y) * smoothstep(H - 0.05, H - 0.2, q.y);
  c += vec3(1.0, 0.95, 0.9) * tall * (0.34 * smoothstep(0.06, 0.035, abs(nx + 0.77)) * (0.25 + 0.75 * up) + 0.1 * smoothstep(0.05, 0.0, abs(nx + 0.6)) * up + 0.16 * bell((nx - 0.87) / 0.03) * up);
  float rim = oval(q - vec2(0.0, H), vec2(W - 0.008, e * W - 0.004));
  c += vec3(1.0, 0.96, 0.92) * bell(rim / 0.008) * (q.y < H ? 0.8 : 0.32) * (0.18 + 0.9 * bell((nx + 0.55) / 0.3) + 0.5 * bell((nx - 0.8) / 0.18));
  return vec4(c, stops) * there;
}

vec4 surface(vec2 uv) {
  vec2 p = (uv - vec2(0.5)) * vec2(3.6, 3.0);
  vec4 a = vec4(0.0);
  float low = -0.17 * 0.82 * u[2], bar = u[4] + low, faint = 1.0;
  vec2 at = p;
  /* The bar's polished, so under it is everything that's over it. */
  if (p.y < bar) {
    at.y = 2.0 * bar - p.y;
    faint = 0.34 * exp((p.y - bar) * 13.0);
  }
  for (int i = ZERO; i < 6; i++) {
    int k = 8 + i * 6;
    if (u[k + 1] < 0.004) continue;
    vec2 q = turn(at - vec2(u[k], u[4] + u[7]), -u[k + 5]);
    q.y += (1.0 - u[k + 1]) * 0.3;
    vec4 g = vec4(0.0);
    if (abs(q.x) < u[2] * 1.1 && q.y > low) g = glass(q, u[k + 2], u[k + 3], u[k + 4], float(i) * 1.7) * faint;
    /* And what comes out of the bottom of it, onto the bar. */
    vec2 spot = (p - vec2(u[k], u[4] + low * 1.3)) / vec2(u[2] * 0.95, 0.05);
    float lit = 0.2 * exp(-dot(spot, spot)) * smoothstep(0.0, 0.3, u[k + 2]) * exp(-u[7] * 5.0);
    a += vec4(drunk(1.4, u[k + 4]) * u[5] * lit, lit * 0.5) * u[k + 1] * (1.0 - a.a);
    g *= u[k + 1];
    a = g + a * (1.0 - g.a);
  }
  vec3 lit = pow(vec3(1.0) - exp(-a.rgb), vec3(0.4545));
  return vec4(lit, clamp(max(a.a, max(lit.r, max(lit.g, lit.b))), 0.0, 1.0));
}
`;
