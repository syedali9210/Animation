import { LIGHT } from "./light.ts";

/** What there is to reflect, for anything that's metal. `lamp` is how bright the room is, `swung` is where the lamp's got to, and `glow` is the light behind. */
export const SHINE = (lamp: string, swung: string, glow: string) => `
vec2 turn(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
/* What there is to reflect: a dark room, a window over your left shoulder, and whatever color the light behind it is. */
vec3 around(vec3 r, float soft) {
  float s = 0.03 + soft * 0.5, far = smoothstep(0.05, -0.75, r.z);
  r.xy = turn(r.xy, ${swung});
  vec3 c = vec3(0.006, 0.0055, 0.005) + ${glow} * (0.02 + far * 0.3 * (0.45 + 0.55 * smoothstep(-0.6, 0.8, r.y)));
  if (r.z > -0.35) {
    vec2 h = r.xy / (r.z + 0.62);
    float one = smoothstep(s, -s, slab(turn(h - vec2(-0.6, 0.66), 0.62), vec2(0.4, 0.2), 0.08));
    float two = smoothstep(s, -s, slab(h - vec2(0.25, 1.22), vec2(1.1, 0.12), 0.1)), three = smoothstep(s, -s, slab(turn(h - vec2(0.95, -0.55), 0.5), vec2(0.06, 0.45), 0.06));
    c += vec3(1.0, 0.97, 0.93) * ${lamp} * (3.4 * one / (1.0 + soft * 2.2) + 1.4 * two + 0.55 * three);
  }
  return c;
}
/* The same room, for the crimps. Each one's a little mirror, so it wants a lot of small lights. */
vec3 ringed(vec3 r) {
  float a = atan2(r.y, r.x) + ${swung}, side = 1.0 - abs(r.z);
  float strips = pow(0.5 + 0.5 * cos(a * 4.0 - 0.6), 9.0) * 1.5 + pow(0.5 + 0.5 * cos(a * 9.0 + 1.3), 14.0) * 0.5;
  float key = pow(max(dot(normalize(r.xy + vec2(0.0001)), normalize(vec2(-0.5, 0.86))), 0.0), 3.0);
  return vec3(1.0, 0.97, 0.92) * ${lamp} * smoothstep(0.0, 0.5, side) * (strips * (0.3 + 1.5 * key) + 0.7 * key);
}
`;

/**
 * A bottle cap. Twenty-one crimps, like a real one. A hundred points to the unit, y up, and the cap's in the middle.
 *
 *  0 time   1 one pixel   2 the enamel it was   3 the enamel it's becoming   4 how far that's got   5 turned   6 flipped   7 spun
 *  8 how big   9 how hard it's being pressed   10-12 the color of the light around it   13 how bright the lamp is
 *  14 where the lamp's swung to   15 its shadow   16,17 where that falls   18 how bent it is   19 from one picture to the other
 *  20 how much its lettering glows   21 how bright the light behind it is   22,23 which two pictures   24 whether there's anything written under it
 *
 * The pictures are printed three to a row, and the fifth one is what's under the cap.
 */
export const CAP = LIGHT + `
vec3 behind() { return vec3(u[10], u[11], u[12]); }
${SHINE("u[13]", "u[14]", "behind() * u[21]")}vec3 in_(vec3 v) {
  v.xz = turn(v.xz, u[5]);
  v.yz = turn(v.yz, u[6]);
  v.xy = turn(v.xy, u[7]);
  return v;
}
vec3 out_(vec3 v) {
  v.xy = turn(v.xy, -u[7]);
  v.yz = turn(v.yz, -u[6]);
  v.xz = turn(v.xz, -u[5]);
  return v;
}
/* How far to the metal, and how far to the liner underneath. */
vec2 crown(vec3 p) {
  p.z += u[18] * (0.16 * p.x * p.x - 0.05 * sin(p.y * 3.0 + 1.0) - 0.06);
  float r = length(p.xy), z = p.z + 0.18 + u[9] * 0.06 * (1.0 - smoothstep(0.0, 0.66, r));
  float low = smoothstep(0.34, 0.02, z), f = r < 0.7 ? 0.0 : cos(atan2(p.y, p.x) * 21.0);
  vec2 q = vec2(r - low * 0.042 * f, z);
  float d = melt(seg(q, vec2(0.0, 0.372), vec2(0.755, 0.34)), seg(q, vec2(0.755, 0.34), vec2(0.868, 0.24)), 0.1);
  d = melt(d, seg(q, vec2(0.868, 0.24), vec2(0.966, 0.0)), 0.08);
  vec2 l = abs(vec2(r, z - 0.3)) - vec2(0.765, 0.01);
  return vec2(d - 0.022, length(max(l, vec2(0.0))) + min(max(l.x, l.y), 0.0) - 0.014);
}
float solid(vec3 p) {
  vec2 c = crown(p);
  return min(c.x, c.y);
}
/* One of the pictures, with the middle of the cap in the middle of it. */
vec4 pic(float i, vec2 q) {
  float row = floor(i / 3.0 + 0.01);
  return look(vec2(i - row * 3.0 - 1.0, 1.0 - row) + q * 0.62);
}
/* Black, lime, gone flat, orange. */
vec3 coat(float k) { return k < 0.5 ? vec3(0.0046, 0.0044, 0.0043) : k < 1.5 ? vec3(0.012, 0.3, 0.03) : k < 2.5 ? vec3(0.042, 0.041, 0.04) : vec3(0.9, 0.105, 0.008); }

vec4 shot(vec2 p) {
  vec2 s = p / u[8];
  vec3 eye = vec3(0.0, 0.0, 6.0), ray = normalize(vec3(s, -6.0)), o = in_(eye), d = in_(ray);
  float b = dot(eye, ray), h = b * b - 34.8;
  if (h < 0.0) return vec4(0.0);
  float t = -b - sqrt(h), end = -b + sqrt(h), near_ = 9.0, best = t;
  for (int i = ZERO; i < 64; i++) {
    float gap = solid(o + d * t);
    if (gap < near_) {
      near_ = gap;
      best = t;
    }
    if (gap < 0.0007 || t > end) break;
    t += gap * 0.8;
  }
  float px = u[1] / u[8], there = 1.0 - smoothstep(0.0, px * 1.1, near_);
  if (there <= 0.0) return vec4(0.0);
  vec3 at = o + d * best;
  vec2 e = vec2(0.0016, -0.0016);
  vec3 n = normalize(e.xyy * solid(at + e.xyy) + e.yyx * solid(at + e.yyx) + e.yxy * solid(at + e.yxy) + e.xxx * solid(at + e.xxx));
  vec2 both = crown(at);
  float r = length(at.xy), k = smoothstep(0.72, 0.95, r);
  bool top = dot(vec2(dot(n.xy, at.xy) / max(r, 0.001), n.z), vec2(mix(0.0, 0.9, k), mix(1.0, 0.43, k))) > 0.0;
  bool liner = both.y < both.x, face = !liner && top && r < 0.8;
  /* Enamel's poured on, so it stands a little proud, like a drop. */
  if (face) n = normalize(n + vec3(at.xy * (0.3 + 0.5 * smoothstep(0.7, 0.78, r)), 0.0));
  if (liner) n = vec3(0.0, 0.0, -1.0);
  vec3 N = normalize(out_(n)), V = -ray, R = reflect(ray, N);
  float facing = clamp(dot(N, V), 0.0, 1.0), rim = pow(1.0 - facing, 5.0);
  float lit = 0.3 + 0.8 * max(dot(N, normalize(vec3(-0.45, 0.7, 0.55))), 0.0);
  vec3 c, glow = behind() * u[21], gold = mix(vec3(1.05, 0.62, 0.22), vec3(1.1, 0.88, 0.56), rim);
  if (liner) {
    /* Under the cap. */
    vec4 w = pic(4.0, vec2(at.x, -at.y)) * u[24];
    float shade = mix(0.3, 1.0, smoothstep(0.8, 0.5, r)) * (0.78 + 0.22 * smoothstep(-0.8, 0.8, dot(out_(at).xy, vec2(-0.5, 0.7))));
    vec3 base = mix(vec3(1.0, 0.94, 0.82), pow(w.rgb / max(w.a, 0.01), vec3(2.2)), w.a);
    c = base * shade * (0.7 + 1.5 * lit) * u[13] + base * glow * 0.03;
    c *= 1.0 - 0.3 * bell((r - 0.69) / 0.012);
  } else if (face) {
    /* On top of it. */
    vec4 w = mix(pic(u[22], at.xy), pic(u[23], at.xy), u[19]);
    vec3 base = mix(coat(u[2]), coat(u[3]), u[4]), print = pow(w.rgb / max(w.a, 0.01), vec3(2.2));
    float inlay = bell((r - 0.685) / 0.007);
    c = base * (lit * u[13] + 0.2) * (1.0 + 0.5 * smoothstep(0.75, 0.0, r));
    c = mix(c, print * (0.9 * u[13] + 0.1), w.a);
    /* A window, and the light coming up from underneath. */
    float high = dot(R.xy, vec2(-0.35, 0.937));
    c += vec3(1.0, 0.97, 0.94) * u[13] * (0.05 * smoothstep(0.3, 0.95, high) + 0.5 * smoothstep(0.9, 0.925, high) * smoothstep(1.0, 0.94, high) * smoothstep(0.79, 0.74, r));
    c += glow * 0.05 * smoothstep(0.12, -0.5, R.y) * smoothstep(0.5, 0.75, r);
    c += around(R, 0.1) * rim;
    c = mix(c, (around(R, 0.3) * 0.7 + ringed(normalize(vec3(R.xy, 0.0))) * 0.35 + vec3(0.25)) * gold, inlay);
    c += print * w.a * u[20];
  } else {
    /* Gold, where it's crimped. */
    vec3 m = around(R, top ? 0.1 : 0.3) * 1.2 + ringed(R) * (top ? 1.0 : 0.5);
    float deep = mix(0.3, 1.0, smoothstep(-0.1, 0.16, at.z + 0.1));
    c = (m * deep + vec3(0.03) * lit) * gold * (top ? 1.0 : 0.6);
    c += glow * gold * 0.4 * pow(1.0 - facing, 3.0);
  }
  return vec4(c, 1.0) * there;
}

vec4 surface(vec2 p) {
  float px = u[1], r = length(p) / u[8];
  vec4 a = vec4(0.0);
  if (r < 1.2) a = (shot(p + vec2(0.36, 0.13) * px) + shot(p + vec2(-0.13, 0.36) * px) + shot(p - vec2(0.36, 0.13) * px) + shot(p + vec2(0.13, -0.36) * px)) * 0.25;
  vec3 c = film(a.rgb / max(a.a, 0.001), p) * a.a;
  float away = length((p - vec2(u[16], u[17])) / u[8]), dark = u[15] * bell(max(away - 0.6, 0.0) / 0.4) * smoothstep(1.5, 1.25, max(abs(p.x), abs(p.y)));
  return vec4(c, a.a + dark * (1.0 - a.a));
}
`;
