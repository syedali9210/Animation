/**
 * Footage nobody had to shoot: five shots of one road trip, and the color work you'd do to them.
 * Each is a function of where you're looking and when, so it can be cut, scrubbed and graded like any other clip.
 */
export const FILM = `uniform float u_scene, u_next, u_mix, u_zoom, u_wipe, u_when, u_then;
uniform float u_exposure, u_temp, u_contrast, u_sat, u_fade, u_grain, u_vig, u_amount;
uniform vec3 u_shadow, u_high;

float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hh(vec2 p) { float n = h2(p); return vec2(n, h2(p + n + 17.1)); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; }
  return s;
}
/* A row of pines, standing on nothing. How tall they are here. */
float pines(float x, float w, float tall, float seed) {
  float h = 0.0;
  for (int k = -1; k <= 1; k++) {
    float id = floor(x / w) + float(k), r = h1(id + seed);
    float d = abs(x - (id + 0.5 + (h1(id + seed + 9.0) - 0.5) * 0.7) * w) / (w * (0.75 + 0.4 * r));
    float y = max(0.0, 1.0 - d);
    h = max(h, tall * (0.45 + 0.55 * r) * (y - 0.07 * fract(y * 7.0)));
  }
  return h;
}

/* 0: the sun going into the sea. */
vec3 dusk(vec2 p, vec2 sun, float hz, float t) {
  float y = clamp((p.y - hz) / 0.56, 0.0, 1.0), r = length(p - sun);
  vec3 c = mix(vec3(1.0, 0.7, 0.42), vec3(0.87, 0.45, 0.36), smoothstep(0.0, 0.3, y));
  c = mix(c, vec3(0.4, 0.31, 0.45), smoothstep(0.2, 0.66, y));
  c = mix(c, vec3(0.14, 0.18, 0.32), smoothstep(0.52, 1.0, y));
  float n = fbm(vec2(p.x * 1.9 + t * 0.02, (p.y - hz) * 8.0) + 3.0);
  float m = smoothstep(0.46, 0.74, n) * smoothstep(0.03, 0.2, y);
  vec3 cloud = mix(vec3(0.96, 0.5, 0.34), vec3(0.27, 0.21, 0.33), smoothstep(0.1, 0.75, y)) + vec3(1.0, 0.5, 0.2) * exp(-r * 4.0) * 0.5;
  c = mix(c, cloud, m * 0.85);
  c += vec3(1.0, 0.58, 0.28) * exp(-r * 4.6) * 0.55;
  c = mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.056, 0.051, r));
  return c + vec3(1.0, 0.8, 0.5) * exp(-r * 16.0) * 0.5;
}
vec3 coast(vec2 p, float t) {
  float hz = -0.07;
  vec2 sun = vec2(0.24, 0.03);
  float land = hz + 0.17 * smoothstep(-0.28, -0.95, p.x) * (0.55 + fbm(vec2(p.x * 5.0, 2.0))) + pines(p.x, 0.014, 0.02, 4.0) * smoothstep(-0.36, -0.46, p.x);
  if (p.y > hz) {
    vec3 c = dusk(p, sun, hz, t);
    vec3 rock = mix(vec3(0.2, 0.12, 0.15), vec3(0.5, 0.24, 0.18), smoothstep(-0.9, -0.2, p.x) * 0.7);
    return mix(c, rock, smoothstep(0.002, -0.002, p.y - land) * step(p.x, -0.28));
  }
  float d = hz - p.y, far = 1.0 / (d + 0.02);
  float swell = fbm(vec2(p.x * 7.0 / (0.25 + d * 2.2) * 0.4 + t * 0.08, far * 2.2 + t * 0.7)) - 0.5;
  vec3 up = dusk(vec2(p.x + swell * 0.1 * d, hz + 0.06 + d * 1.05 + swell * 0.12), vec2(sun.x, 9.0), hz, t);
  vec3 c = mix(up * 0.82, vec3(0.08, 0.13, 0.2) + up * 0.16, smoothstep(0.0, 0.46, d));
  c += swell * 0.3 * smoothstep(0.01, 0.14, d) * vec3(1.0, 0.66, 0.5);
  float wide = 0.035 + d * 0.42, path = exp(-(p.x - sun.x) * (p.x - sun.x) / (wide * wide));
  float bits = vn(vec2(p.x * 70.0 / (1.0 + d * 3.0), far * 5.2 + t * 2.1)) * 0.6 + vn(vec2(p.x * 31.0, far * 3.1 - t * 1.2)) * 0.5;
  c += vec3(1.0, 0.76, 0.46) * path * (0.2 + 1.3 * smoothstep(0.52, 0.88, bits)) * (1.05 - d * 1.7);
  float foam = -0.4 + 0.035 * sin(p.x * 2.4 + t * 0.45) + 0.03 * (fbm(vec2(p.x * 4.0, t * 0.15)) - 0.5);
  float sand = smoothstep(0.004, -0.004, p.y - foam);
  vec3 beach = mix(vec3(0.46, 0.27, 0.21), vec3(0.24, 0.15, 0.15), smoothstep(-0.4, -0.5, p.y));
  c = mix(c, beach + up * 0.12, sand);
  return c + vec3(0.9, 0.68, 0.55) * exp(-abs(p.y - foam - 0.006) * 150.0) * (0.35 + 0.65 * fbm(vec2(p.x * 24.0, t * 0.4)));
}

/* 1: hills, one behind another, with the morning between them. */
vec3 ridge(vec2 p, float t) {
  vec2 sun = vec2(0.42, 0.2);
  float r = length(p - sun);
  vec3 c = mix(vec3(0.98, 0.85, 0.7), vec3(0.5, 0.64, 0.75), smoothstep(-0.05, 0.52, p.y));
  c += vec3(1.0, 0.72, 0.4) * (exp(-r * 3.0) * 0.5 + exp(-r * 12.0) * 0.35);
  c += smoothstep(0.052, 0.044, r) * 0.4;
  for (int i = 0; i < 6; i++) {
    float f = float(i), k = f / 5.0;
    float x = p.x * (0.9 + k * 0.9) + t * (0.004 + 0.022 * k) + f * 7.3;
    float h = 0.17 - k * 0.5 + (fbm(vec2(x * 1.5, f * 3.1)) - 0.5) * (0.62 - 0.2 * k);
    float down = max(0.0, h - p.y);
    if (i > 2) h += pines(x, 0.018 + 0.016 * (k - 0.5), 0.02 + 0.09 * (k - 0.4), f * 13.0);
    vec3 col = mix(vec3(0.66, 0.72, 0.76), vec3(0.04, 0.08, 0.085), pow(k, 0.75));
    col = mix(col, vec3(0.93, 0.84, 0.74), smoothstep(0.0, 0.26, down) * (0.78 - k * 0.7));
    col += vec3(0.5, 0.28, 0.1) * exp(-r * 2.4) * (1.0 - k) * 0.5;
    c = mix(c, col, smoothstep(0.0025, -0.0025, p.y - h));
  }
  float mist = smoothstep(0.42, 0.8, fbm(vec2(p.x * 1.4 + t * 0.06, p.y * 4.4 - t * 0.01)));
  return mix(c, vec3(0.95, 0.87, 0.79), mist * 0.32 * smoothstep(0.22, -0.2, p.y) * smoothstep(-0.5, -0.3, p.y));
}

/* 2: the city, through a wet window. */
vec3 lights(vec2 p, float t) {
  vec3 c = mix(vec3(0.05, 0.05, 0.085), vec3(0.015, 0.022, 0.05), smoothstep(-0.4, 0.4, p.y));
  for (int l = 0; l < 2; l++) {
    float f = float(l), s = 4.2 + f * 2.8;
    vec2 q = p * s + vec2(t * (0.1 + 0.08 * f) + f * 3.7, f * 1.3), id = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 cell = id + vec2(i, j), r = hh(cell + f * 31.7);
      float pick = h2(cell * 1.7 + f * 5.0);
      float d = length(q - cell - 0.5 - (r - 0.5) * 0.9), R = 0.3 + 0.36 * r.x;
      float y = (cell.y + 0.5) / s;
      float on = step(0.4, h2(cell + 3.3)) * smoothstep(0.42, 0.05, abs(y + 0.04)) * (0.75 + 0.25 * sin(t * 1.3 + r.y * 40.0));
      vec3 col = pick < 0.5 ? vec3(1.0, 0.6, 0.22) : pick < 0.72 ? vec3(1.0, 0.2, 0.15) : pick < 0.88 ? vec3(0.22, 0.72, 0.8) : vec3(0.85, 0.88, 1.0);
      c += col * on * (smoothstep(R, R - 0.07, d) * 0.34 + smoothstep(R - 0.12, R - 0.02, d) * smoothstep(R + 0.01, R - 0.02, d) * 0.2);
    }
  }
  return c;
}
vec3 rain(vec2 p, float t) {
  vec2 off = vec2(0.0);
  float rim = 0.0, wet = 0.0;
  for (int l = 0; l < 2; l++) {
    float s = l == 0 ? 8.5 : 21.0;
    vec2 q = p * s, id = floor(q), r = hh(id + float(l) * 7.0);
    float R = (0.15 + 0.22 * r.x) * step(l == 0 ? 0.52 : 0.6, r.y);
    vec2 d = q - id - 0.5 - (r - 0.5) * 0.45;
    d.y *= 0.86;
    float a = length(d);
    if (R > 0.0 && a < R) { off = d / R * (l == 0 ? 0.1 : 0.045) * (1.0 + a / R); rim = smoothstep(R * 0.3, R, a) * (l == 0 ? 1.0 : 0.6); wet = smoothstep(R, R * 0.8, a) * (l == 0 ? 0.9 : 0.5); }
  }
  float col = floor(p.x * 7.0), seed = h1(col + 2.0);
  float run = fract(t * (0.06 + 0.09 * seed) + seed * 5.0);
  vec2 d = vec2(fract(p.x * 7.0) - 0.5 - (seed - 0.5) * 0.5 - 0.06 * sin(p.y * 30.0 + col), (p.y - 0.62 + run * 1.35) * 5.0);
  float a = length(d * vec2(1.0, 0.72)), tail = smoothstep(0.09, 0.02, abs(d.x)) * smoothstep(0.0, 0.2, d.y) * smoothstep(2.6, 0.2, d.y);
  if (a < 0.17) { off = d * 1.3; wet = smoothstep(0.17, 0.14, a); rim = smoothstep(0.1, 0.17, a); }
  else if (tail > 0.1) { off = vec2(d.x * 1.2, 0.0); wet = max(wet, tail * 0.6); }
  vec3 blur = lights(p, t);
  blur = mix(blur, vec3(dot(blur, vec3(0.333))) + vec3(0.02, 0.025, 0.035), 0.16);
  blur += vec3(0.018, 0.02, 0.03) + blur * 0.35;
  return wet > 0.0 ? mix(blur, (lights(p - off * 2.4, t) * 1.5 + vec3(0.05, 0.055, 0.07)) * (1.0 - rim * 0.5), wet) : blur;
}

/* 3: driving, with the last of the light in front. */
vec3 road(vec2 p, float t) {
  float hz = 0.03, bend = 0.1 * sin(t * 0.22);
  p.y += 0.0025 * sin(t * 9.0) * vn(vec2(t * 3.0, 1.0));
  vec3 c;
  if (p.y > hz) {
    float y = (p.y - hz) / 0.47;
    c = mix(vec3(0.98, 0.56, 0.32), vec3(0.5, 0.33, 0.43), smoothstep(0.0, 0.28, y));
    c = mix(c, vec3(0.09, 0.15, 0.28), smoothstep(0.16, 0.8, y));
    float n = fbm(vec2(p.x * 2.0 + t * 0.01, y * 5.0));
    c = mix(c, mix(vec3(0.75, 0.36, 0.3), vec3(0.14, 0.16, 0.28), smoothstep(0.1, 0.6, y)), smoothstep(0.48, 0.75, n) * 0.7);
    float hill = hz + 0.02 + 0.2 * fbm(vec2(p.x * 1.4 + 2.0 + bend, 1.0)) * smoothstep(0.05, 0.5, abs(p.x - bend) + 0.08);
    c = mix(c, vec3(0.16, 0.12, 0.17), smoothstep(0.003, -0.003, p.y - hill));
    float near = hz + pines(p.x - bend * 0.4, 0.03, 0.1 * smoothstep(0.12, 0.7, abs(p.x - bend)), 2.0);
    c = mix(c, vec3(0.045, 0.04, 0.055), smoothstep(0.002, -0.002, p.y - near));
  } else {
    float d = hz - p.y, z = 0.16 / (d + 0.004);
    float x = (p.x - bend * exp(-d * 9.0)) / (d + 0.004), go = z * 2.2 + t * 2.6;
    vec3 grass = vec3(0.045, 0.04, 0.038) + 0.05 * vn(vec2(x * 2.2, go * 3.0)) * vec3(1.0, 0.8, 0.5);
    vec3 tar = vec3(0.062, 0.06, 0.07) * (0.8 + 0.4 * vn(vec2(x * 26.0, go * 22.0)));
    float edge = 1.28, soft = 0.012 / (d + 0.02);
    float on = smoothstep(edge + soft, edge - soft, abs(x));
    c = mix(grass, tar, on);
    float lamp = exp(-x * x * 0.55) * smoothstep(0.02, 0.5, d);
    c += on * (vec3(1.0, 0.86, 0.66) * lamp * 0.22);
    c += (1.0 - on) * vec3(0.8, 0.7, 0.4) * exp(-x * x * 0.2) * smoothstep(0.05, 0.5, d) * 0.1 * vn(vec2(x * 5.0, go * 7.0));
    float line = smoothstep(0.05 + soft, 0.05, abs(x)) * smoothstep(0.42, 0.46, fract(go * 0.62)) + smoothstep(0.035 + soft, 0.03, abs(abs(x) - 1.14));
    c += vec3(1.0, 0.82, 0.48) * line * (0.16 + 0.75 * smoothstep(0.0, 0.4, d));
    c += vec3(0.98, 0.5, 0.28) * exp(-d * 22.0) * 0.34;
  }
  for (int k = -1; k <= 1; k += 2) {
    vec2 q = p - vec2(bend + 0.04 + float(k) * 0.012, hz - 0.022);
    float a = length(q * vec2(1.0, 1.2));
    c += vec3(1.0, 0.12, 0.06) * (smoothstep(0.0065, 0.003, a) * 1.4 + exp(-a * 60.0) * 0.6 + exp(-a * 14.0) * 0.12);
  }
  return c;
}

/* 4: a tent, and everything else. */
vec3 stars(vec2 p, float t) {
  vec3 c = mix(vec3(0.1, 0.12, 0.2), vec3(0.015, 0.025, 0.07), smoothstep(-0.36, 0.42, p.y));
  c += vec3(0.5, 0.26, 0.16) * smoothstep(0.1, -0.42, p.y) * 0.5;
  float a = t * 0.012;
  vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (p - vec2(0.1, -0.3));
  float d = dot(q, vec2(0.72, -0.69)) + 0.18, n = fbm(q * 4.2 + 5.0);
  float way = exp(-d * d * 22.0) * smoothstep(0.2, 0.8, n + 0.12);
  c += (vec3(0.36, 0.4, 0.58) * way + vec3(0.78, 0.6, 0.5) * way * way * 0.6) * 0.56;
  c *= 1.0 - 0.62 * smoothstep(0.44, 0.66, fbm(q * 7.0 + 1.0)) * exp(-d * d * 90.0);
  for (int l = 0; l < 3; l++) {
    float s = 26.0 + float(l) * 24.0;
    vec2 g = q * s, id = floor(g), r = hh(id + float(l) * 3.0);
    float m = h2(id + 8.0), e = length(g - id - 0.2 - r * 0.6);
    c += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), r.y) * step(0.8 - 0.3 * exp(-d * d * 12.0), m) * exp(-e * e * 60.0) * (0.35 + 0.65 * r.x) * (0.85 + 0.15 * sin(t * 2.0 + r.x * 50.0));
  }
  float hill = -0.27 + 0.09 * (fbm(vec2(p.x * 1.6, 4.0)) - 0.5) + pines(p.x, 0.036, 0.16 * smoothstep(0.02, 0.6, abs(p.x - 0.1)), 6.0);
  vec2 at = p - vec2(0.1, -0.295);
  float glow = exp(-length(at * vec2(0.8, 1.2)) * 7.5);
  c += vec3(1.0, 0.52, 0.2) * glow * 0.28;
  c = mix(c, vec3(0.014, 0.016, 0.026) + vec3(0.6, 0.28, 0.08) * glow * 0.42, smoothstep(0.002, -0.002, p.y - hill));
  float side = 0.105 * (1.0 - (at.y + 0.035) / 0.125), tent = step(abs(at.x), side) * step(-0.035, at.y) * step(at.y, 0.09);
  vec3 cloth = mix(vec3(1.0, 0.66, 0.28), vec3(0.75, 0.26, 0.09), smoothstep(0.0, 0.12, length(at - vec2(0.012, -0.01))));
  cloth = mix(cloth, cloth * 0.5, smoothstep(0.006, 0.0, abs(at.x - 0.01 + at.y * 0.1)));
  return mix(c, cloth, tent);
}

vec3 shot(float id, vec2 p, float t) {
  return id < 0.5 ? coast(p, t) : id < 1.5 ? ridge(p, t) : id < 2.5 ? rain(p, t) : id < 3.5 ? road(p, t) : stars(p, t);
}
vec3 grade(vec3 c) {
  c *= exp2(u_exposure);
  c *= vec3(1.0 + 0.2 * u_temp, 1.0 + 0.02 * u_temp, 1.0 - 0.2 * u_temp);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.0 + u_sat);
  c = (c - 0.42) * (1.0 + u_contrast) + 0.42;
  c += u_shadow * (1.0 - smoothstep(0.0, 0.6, l)) + u_high * smoothstep(0.35, 1.0, l);
  return mix(c, c * 0.86 + 0.075, u_fade);
}

void main() {
  vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0) / u_zoom;
  vec3 c = shot(u_scene, p, u_when);
  if (u_mix > 0.001) c = mix(c, shot(u_next, p, u_then), u_mix);
  c = pow(max(c, 0.0), vec3(0.92));
  float on = u_amount * (u_wipe < 0.0 ? 1.0 : step(u_wipe, uv.x));
  c = mix(c, grade(c), on);
  c *= 1.0 - u_vig * on * smoothstep(0.25, 1.0, length((uv - 0.5) * vec2(1.15, 1.0)) * 1.25);
  c += (h2(floor(uv * u_res / max(1.0, u_res.y / 420.0)) + fract(u_t * 7.13) * 91.0) - 0.5) * (0.018 + u_grain * on);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
