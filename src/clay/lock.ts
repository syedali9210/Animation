import { SHINE } from "./cap.ts";
import { LIGHT } from "./light.ts";

/**
 * A combination lock: a black enamel plate with a crimped gold rim, six wheels, and a hoop that comes up when you get it right.
 * A hundred points to the unit, y up.
 *
 *  0 time   1 one pixel   2-4 the light behind it   5 how bright that is   6-11 where each wheel has got to   12-17 how lit each one is
 *  18-23 how fast each one's going   24 how far up the hoop is   25 how far round   26 which wheel's next   27 how much that shows
 *  28 where the lamp's swung to   29 how bright it is   30 its shadow
 *
 * There are fourteen things on a wheel: nothing, nought to nine, nothing, its own letter, and nothing. They're printed six to a row.
 */
export const LOCK = LIGHT + SHINE("u[29]", "u[28]", "behind()").replace("\n", "\nvec3 behind() { return vec3(u[2], u[3], u[4]) * u[5]; }\n") + `
vec3 gold(float rim) { return mix(vec3(1.05, 0.62, 0.22), vec3(1.1, 0.88, 0.56), rim); }
/* What you'd see in it, looking straight at it. */
vec3 bounce(vec3 n) { return vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0); }
vec3 metal(vec3 n, float soft) {
  vec3 r = bounce(n);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 5.0);
  return (around(r, soft) * 1.2 + ringed(r) * 0.8 + vec3(0.03) * u[29]) * gold(rim) + behind() * gold(rim) * 0.25 * pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
}

/* One of the things printed on the wheels, with the middle of it in the middle. */
vec4 face(float n, vec2 q) {
  float row = floor(n / 6.0 + 0.01);
  return look(vec2((n - row * 6.0 + 0.5) * 0.566667 - 1.7, 1.2 - row) + q);
}

/* The hoop. The right leg stays in the lock, and the left one comes out of it. */
vec4 hoop(vec2 p) {
  float k = cos(u[25]), high = 0.5 + u[24], left = 0.66 - 1.32 * k, mid = (0.66 + left) * 0.5, wide = 0.66 * k;
  vec2 to;
  if (p.y > high) {
    vec2 q = vec2((p.x - mid) / k, p.y - high);
    float l = max(length(q), 0.001);
    vec2 way = vec2(q.x / k, q.y) / l;
    to = way * (l - 0.66) / max(dot(way, way), 0.001);
  } else {
    bool near = p.x < mid;
    float foot = near ? u[24] + 0.06 : -0.5;
    to = vec2(p.x - (near ? left : 0.66), min(p.y - foot, 0.0));
  }
  float d = length(to), there = ink(d - 0.125, u[1] * 1.3);
  if (there <= 0.0) return vec4(0.0);
  vec2 n = to / 0.125;
  float flat_ = min(dot(n, n), 0.995);
  vec3 N = vec3(n, sqrt(1.0 - flat_)), c = (metal(N, 0.16) + gold(0.2) * 0.12 * u[29] * max(dot(N, vec3(-0.35, 0.6, 0.72)), 0.0)) * mix(0.18, 1.0, smoothstep(0.16, 0.5, p.y));
  return vec4(c, 1.0) * there;
}

/* Whichever wheel this is on. */
vec3 wheel(vec2 b) {
  float side = b.x < 0.0 ? -1.0 : 1.0, j = clamp(floor((abs(b.x) - 0.685) / 0.4 + 0.5), -1.0, 1.0);
  float i = side < 0.0 ? 1.0 - j : 4.0 + j, x = (abs(b.x) - 0.685 - j * 0.4) * side;
  int n = int(i + 0.5);
  float s = clamp(b.y / 0.46, -0.99, 0.99), th = asin(s), z = cos(th), at = u[6 + n] + th / 1.1, smear = min(abs(u[18 + n]) * 0.011, 0.7);
  vec4 w = vec4(0.0);
  for (int k = ZERO; k < 9; k++) {
    float c = at + smear * (float(k) * 0.125 - 0.5), cell = floor(c + 0.5), off = c - cell;
    cell -= 14.0 * floor(cell / 14.0);
    w += face(cell < 10.5 ? cell : abs(cell - 12.0) < 0.5 ? 11.0 + i : 0.0, vec2(x, off * 0.506)) / 9.0;
  }
  vec3 norm_ = vec3(x * 0.7, s, z), r = bounce(normalize(norm_));
  float lit = 0.12 + 1.0 * pow(max(dot(normalize(norm_), normalize(vec3(0.0, 0.34, 0.94))), 0.0), 2.0), on = u[12 + n];
  vec3 cream = vec3(1.0, 0.91, 0.76), c = vec3(0.026, 0.024, 0.023) * lit * u[29] + behind() * (0.012 + 0.05 * on) * z * z;
  c += vec3(1.0, 0.97, 0.93) * u[29] * 0.05 * smoothstep(0.62, 0.84, s) * smoothstep(0.96, 0.84, s);
  c = mix(c, cream * (0.03 + 1.25 * pow(lit / 1.12, 2.4) * u[29]), w.a);
  c += (cream * 0.55 + behind() * 0.14) * w.a * on;
  /* Its edges are gold, and they're milled, so you can get a grip. */
  float brim = smoothstep(0.148, 0.156, abs(x)), mill = 0.5 + 0.5 * cos((u[6 + n] * 1.1 + th) * 34.0);
  vec3 edge = normalize(vec3(sign(x) * 0.35, s + (mill - 0.5) * 0.3, z));
  c = mix(c, metal(edge, 0.2) * mix(0.3, 1.0, mill), brim);
  c *= smoothstep(0.193, 0.183, abs(x));
  /* And it's a little way in. */
  return c * smoothstep(0.43, 0.2, b.y) * mix(0.35, 1.0, smoothstep(-0.43, -0.28, b.y)) * 1.1;
}

vec4 plate(vec2 b) {
  vec2 k = vec2(1.1, 0.36), q = abs(b) - k, way = vec2(b.x < 0.0 ? -1.0 : 1.0, b.y < 0.0 ? -1.0 : 1.0);
  float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - 0.4, e = -d;
  if (d > 0.06) return vec4(0.0);
  bool corner = q.x > 0.0 && q.y > 0.0;
  vec2 out_ = corner ? normalize(q) : q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  /* How far round the edge this is, and whether that's the top of a crimp or the bottom of one. */
  float s = corner ? k.y + atan2(q.y, q.x) * 0.4 : q.x > q.y ? abs(b.y) : k.y + 0.62832 + k.x - abs(b.x), f = cos(s * 36.1047);
  float there = ink(d - 0.016 * f, u[1] * 1.3);
  if (there <= 0.0) return vec4(0.0);
  float rim = 1.0 - smoothstep(0.14, 0.152, e);
  vec3 c = vec3(0.0);
  if (rim > 0.0) {
    float low = 1.0 - smoothstep(0.02, 0.145, e), lean = mix(0.94, 0.42, smoothstep(0.0, 0.11, e));
    vec2 along = vec2(-out_.y, out_.x) * way;
    vec3 n = normalize(vec3(out_ * way * lean + along * sin(s * 36.1047) * 0.85 * low, sqrt(1.0 - lean * lean)));
    c = metal(n, 0.1) * mix(0.3, 1.0, smoothstep(-0.01, 0.08, e)) * mix(1.0, 0.45 + 0.55 * (0.5 + 0.5 * f), low);
  }
  if (rim < 1.0) {
    /* Enamel's poured on, so it stands a little proud. */
    vec3 n = normalize(vec3(b.x * 0.2 + out_.x * way.x * 0.5 * smoothstep(0.3, 0.16, e), b.y * 0.5 + out_.y * way.y * 0.5 * smoothstep(0.3, 0.16, e), 1.0)), r = bounce(n);
    float high = dot(r.xy, vec2(-0.3, 0.954));
    vec3 face_ = vec3(0.006, 0.0057, 0.0055) * (0.5 + 0.9 * smoothstep(-0.8, 0.8, b.y)) * u[29];
    face_ += vec3(1.0, 0.97, 0.94) * u[29] * (0.02 * smoothstep(0.0, 0.75, high) + 0.16 * smoothstep(0.62, 0.66, high) * smoothstep(0.82, 0.68, high) * smoothstep(0.15, 0.24, e));
    face_ += behind() * 0.02 * smoothstep(0.2, 0.75, b.y) + around(r, 0.2) * 0.03;
    vec3 trim = metal(normalize(vec3(out_ * way * 0.55, 0.8)), 0.25) + gold(0.3) * 0.22 * u[29];
    face_ = mix(face_, trim, bell((e - 0.198) / 0.0075));
    /* Two windows, with three wheels in each. */
    float in_ = slab(vec2(abs(b.x) - 0.685, b.y), vec2(0.6, 0.4), 0.07);
    face_ = mix(face_, wheel(b), ink(in_, u[1] * 1.3));
    face_ = mix(face_, metal(normalize(vec3(0.0, b.y > 0.0 ? -0.5 : 0.5, 0.8)), 0.3) * 0.8 + gold(0.3) * 0.2 * u[29], bell((in_ - 0.012) / 0.011));
    face_ = mix(face_, metal(normalize(vec3(b / 0.05, 0.8)), 0.1), ink(length(b) - 0.032, u[1] * 1.3));
    /* Some advice, and which wheel's next. */
    if (abs(b.x) < 1.2 && abs(b.y - 0.485) < 0.09) face_ = mix(face_, gold(0.4) * 0.75 * u[29], look(vec2(b.x, b.y - 0.485 - 1.5)).a);
    vec2 t = vec2(abs(b.x - u[26]), b.y + 0.505);
    float tip = max(dot(t, normalize(vec2(1.0, 0.8))) - 0.052, -t.y - 0.02), shine = ink(tip - 0.004, u[1] * 1.5);
    face_ += (behind() * 0.3 + vec3(0.9, 0.8, 0.62)) * shine * u[27] + behind() * 0.05 * exp(-dot(t, t) * 40.0) * u[27];
    c = mix(face_, c, rim);
  }
  return vec4(c, 1.0) * there;
}

vec4 all_(vec2 p) {
  vec2 b = p + vec2(0.0, 0.55);
  vec4 a = plate(b);
  if (a.a > 0.999) return a;
  vec4 h = hoop(p);
  /* The collars it goes in through. */
  vec2 c = vec2(abs(p.x) - 0.66, p.y - 0.23);
  float ring = ink(slab(c, vec2(0.165, 0.055), 0.03), u[1] * 1.3);
  vec4 o = vec4(metal(normalize(vec3(c.x * 5.0, 0.35, 0.7)), 0.2) * 0.7, 1.0) * ring;
  h = o + h * (1.0 - o.a);
  return a + h * (1.0 - a.a);
}

vec4 surface(vec2 p) {
  float px = u[1];
  vec4 a = (all_(p + vec2(0.36, 0.13) * px) + all_(p + vec2(-0.13, 0.36) * px) + all_(p - vec2(0.36, 0.13) * px) + all_(p + vec2(0.13, -0.36) * px)) * 0.25;
  vec3 c = film(a.rgb / max(a.a, 0.001), p) * a.a;
  vec2 b = p + vec2(0.0, 0.66), q = abs(b) - vec2(1.0, 0.3);
  float away = length(max(q, vec2(0.0))) - 0.4, dark = u[30] * bell(max(away, 0.0) / 0.3) * smoothstep(1.7, 1.45, max(abs(p.x), abs(p.y)));
  return vec4(c, a.a + dark * (1.0 - a.a));
}
`;
