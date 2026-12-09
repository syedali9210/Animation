import { SHINE } from "./cap.ts";
import { LIGHT } from "./light.ts";

/**
 * A can of soda, standing up. A hundred points to the unit, y up, and the can's in the middle.
 *
 *  0 time   1 one pixel   2 spun   3 tipped toward you: at a quarter turn you're looking straight down on it   4 rolled   5 how big
 *  6 which label   7 how bright the lamp is   8 where that's swung to   9-11 the light behind it   12 how bright that is   13 its shadow   14 how cold it is
 *
 * The labels are printed one above another, four of them, and each goes all the way round.
 */
export const CAN = LIGHT + SHINE("u[7]", "u[8]", "behind()").replace("\n", "\nvec3 behind() { return vec3(u[9], u[10], u[11]) * u[12]; }\n") + `
vec3 in_(vec3 v) {
  v.xy = turn(v.xy, -u[4]);
  v.yz = turn(v.yz, -u[3]);
  return v;
}
vec3 out_(vec3 v) {
  v.yz = turn(v.yz, u[3]);
  v.xy = turn(v.xy, u[4]);
  return v;
}
/* The ring you pull. */
float tab(vec3 p) {
  vec2 k = turn(p.xz, u[2]) - vec2(0.0, 0.045);
  float ring = abs(slab(k - vec2(0.0, 0.035), vec2(0.056, 0.062), 0.054)) - 0.017;
  vec2 w = vec2(min(ring, slab(k + vec2(0.0, 0.055), vec2(0.05, 0.034), 0.03)), abs(p.y - 0.612) - 0.005);
  return length(max(w, vec2(0.0))) + min(max(w.x, w.y), 0.0) - 0.008;
}
float solid(vec3 p) {
  vec2 q = vec2(length(p.xz), p.y);
  float d = min(seg(q, vec2(0.0, -0.585), vec2(0.17, -0.615)), seg(q, vec2(0.17, -0.625), vec2(0.215, -0.64)));
  d = melt(d, seg(q, vec2(0.215, -0.64), vec2(0.298, -0.56)), 0.03);
  d = melt(d, seg(q, vec2(0.298, -0.56), vec2(0.298, 0.43)), 0.07);
  d = melt(d, seg(q, vec2(0.298, 0.43), vec2(0.238, 0.575)), 0.09);
  d = min(d, seg(q, vec2(0.243, 0.6), vec2(0.243, 0.632)) - 0.007);
  d = min(d, seg(q, vec2(0.225, 0.6), vec2(0.19, 0.583)));
  d = min(d, seg(q, vec2(0.0, 0.59), vec2(0.19, 0.583)));
  return min(d - 0.013, p.y > 0.55 ? tab(p) : 1.0);
}
vec4 wrap(float n, vec2 at) { return look((vec2(fract(at.x), (3.0 - n + clamp(at.y, 0.004, 0.996)) / 4.0) - vec2(0.5)) * vec2(1.5, 1.9)); }

vec4 shot(vec2 p) {
  vec2 s = p / u[5];
  vec3 eye = vec3(0.0, 0.0, 7.0), ray = normalize(vec3(s, -7.0)), o = in_(eye), d = in_(ray);
  float b = dot(eye, ray), h = b * b - 48.45;
  if (h < 0.0) return vec4(0.0);
  float t = -b - sqrt(h), end = -b + sqrt(h), near_ = 9.0, best = t;
  for (int i = ZERO; i < 52; i++) {
    float gap = solid(o + d * t);
    if (gap < near_) {
      near_ = gap;
      best = t;
    }
    if (gap < 0.0008 || t > end) break;
    t += gap * 0.9;
  }
  float px = u[1] / u[5], there = 1.0 - smoothstep(0.0, px * 1.1, near_);
  if (there <= 0.0) return vec4(0.0);
  vec3 at = o + d * best;
  vec2 e = vec2(0.0018, -0.0018);
  vec3 n = normalize(e.xyy * solid(at + e.xyy) + e.yyx * solid(at + e.yyx) + e.yxy * solid(at + e.yxy) + e.xxx * solid(at + e.xxx));
  float r = length(at.xz), around_ = atan2(at.x, at.z) / 6.28318 + u[2] / 6.28318;
  bool top = at.y > 0.56, foot = at.y < -0.565;
  vec3 c;
  vec4 w = wrap(u[6], vec2(around_ + 0.5, (at.y + 0.565) / 1.125));
  float bead = 0.0;
  if (!top && !foot && u[14] > 0.0) {
    /* It's been in the fridge. */
    for (int k = ZERO; k < 2; k++) {
      float size = k == 0 ? 0.062 : 0.034;
      vec2 g = vec2(around_ * 1.87, at.y) / size + vec2(float(k) * 3.7, float(k) * 1.3), cell = floor(g), f = fract(g) - vec2(0.5);
      float a = hash(cell + vec2(u[6] * 7.0, 2.0)), z = hash(cell * 1.7 + vec2(3.0, u[6]));
      if (a > 0.5 * u[14]) continue;
      vec2 off = f - (vec2(z, fract(z * 7.3)) - vec2(0.5)) * 0.5;
      float big = mix(0.1, 0.3, fract(a * 19.0)), l = length(off) / big;
      if (l > 1.0) continue;
      bead = 1.0 - l * l;
      vec3 side = normalize(vec3(at.z, 0.0, -at.x) + vec3(0.0001));
      n = normalize(n + (side * off.x + vec3(0.0, 1.0, 0.0) * off.y) / big * 0.85);
    }
  }
  vec3 N = normalize(out_(n)), V = -ray, R = reflect(ray, N);
  float facing = clamp(dot(N, V), 0.0, 1.0), rim = pow(1.0 - facing, 4.0), key = max(dot(N, normalize(vec3(-0.5, 0.45, 0.74))), 0.0);
  vec3 gold = mix(vec3(1.05, 0.62, 0.22), vec3(1.1, 0.88, 0.56), rim), glow = behind();
  if (top || foot) {
    /* The ends are bare. */
    float turned = 0.5 + 0.5 * sin(r * 190.0), deep = top ? mix(0.5, 1.0, smoothstep(0.57, 0.63, at.y)) : 0.6;
    if (top && r < 0.2 && at.y < 0.604) {
      n = normalize(n + vec3(at.x, 0.0, at.z) / max(r, 0.01) * (turned - 0.5) * 0.12);
      R = reflect(ray, normalize(out_(n)));
      float shade = 1.0 - 0.55 * exp(-max(tab(at), 0.0) * 34.0);
      deep *= shade;
      /* Where it opens. */
      vec2 k = turn(at.xz, u[2]) + vec2(0.0, 0.095);
      deep *= 1.0 - 0.5 * bell((slab(k, vec2(0.085, 0.06), 0.055)) / 0.008);
    }
    float a = atan2(R.y, R.x) - u[8], brushed = pow(0.5 + 0.5 * cos(a * 2.0 + 0.9), 3.0);
    vec3 m = around(R, 0.2) * 1.1 + ringed(R) * 0.55 + vec3(0.16 + 0.75 * brushed * (top ? 1.0 : 0.3)) * u[7] * (0.3 + 0.7 * key);
    c = m * deep * gold + glow * gold * 0.2 * pow(1.0 - facing, 3.0);
  } else {
    /* Ink on tin, so it's shiny underneath. */
    vec3 ink_ = pow(w.rgb, vec3(2.2));
    float left = smoothstep(0.2, 0.0, abs(N.x + 0.52) - 0.1), right = smoothstep(0.06, 0.0, abs(N.x - 0.78) - 0.025);
    c = ink_ * (0.12 + 1.75 * key * key) * u[7] + ink_ * glow * 0.06;
    c += (ink_ * 1.5 + vec3(0.1)) * u[7] * (0.75 * left * left * (0.5 + 0.5 * N.z) + 0.8 * right);
    c += around(R, 0.06) * (0.05 + 0.5 * rim);
    c += glow * 0.16 * rim;
    c *= mix(0.25, 1.0, smoothstep(0.0, 0.3, facing));
    /* The shoulder catches more of it. */
    c += ink_ * u[7] * 0.5 * smoothstep(0.43, 0.5, at.y) * smoothstep(0.1, 0.6, N.y);
    c = mix(c, c * 0.8 + around(R, 0.02) * 0.4 + vec3(0.05) * u[7] * bead, step(0.001, bead));
  }
  return vec4(c, 1.0) * there;
}

vec4 surface(vec2 p) {
  float px = u[1];
  vec4 a = (shot(p + vec2(0.36, 0.13) * px) + shot(p + vec2(-0.13, 0.36) * px) + shot(p - vec2(0.36, 0.13) * px) + shot(p + vec2(0.13, -0.36) * px)) * 0.25;
  vec3 c = film(a.rgb / max(a.a, 0.001), p) * a.a;
  /* What it's standing on, until it isn't. */
  vec2 f = (p + vec2(0.0, 0.64 * u[5] * cos(u[3]))) / u[5];
  float dark = u[13] * exp(-dot(f * vec2(2.9, 11.0), f * vec2(2.9, 11.0))) * smoothstep(0.74, 0.6, abs(p.x)) * smoothstep(0.94, 0.85, abs(p.y));
  return vec4(c, a.a + dark * (1.0 - a.a));
}
`;
