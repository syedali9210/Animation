/**
 * The clay studio: one soft light, one camera, and whatever has been modelled on the table.
 *
 * Nothing here is a picture or a mesh. Each pixel sends a ray into a distance field and shades what it hits.
 * It's written in the part of GLSL that Metal also understands, so the browser and the SwiftUI app
 * run the same lines: `npm run metal` wraps them for Xcode.
 *
 * `u` is the list of numbers that pose the model. The first six belong to the studio:
 * camera yaw, camera pitch, time, and the color of the table. The last is how far things move while the shutter is open.
 */

export const SHAPES = `
#define AWAY 7.0
#define LIGHT vec3(-0.4118, 0.8236, 0.3900)
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec2 turn(vec2 p, float c, float s) { return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec2 spin(vec2 p, float a) { return turn(p, cos(a), sin(a)); }
float egg(vec3 p, vec3 r) {
  float a = length(p / r);
  return a * (a - 1.0) / length(p / (r * r));
}
float pill(vec3 p, vec3 a, vec3 b, float r) {
  vec3 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r;
}
float block(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
/* A disc lying flat: radius, half height, rounding. */
float disc(vec3 p, float a, float h, float r) {
  vec2 q = vec2(length(p.xz) - a + r, abs(p.y) - h + r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
/* A curved line facing you, like a smile: how wide, how thick. Flip it for a pleased eye. Deep, so it shows on anything round. */
float smile(vec3 p, float a, float r, float way) {
  p.y *= way;
  p.z *= 0.4;
  float ring = length(vec2(length(p.xy) - a, p.z)) - r;
  vec3 tip = vec3(abs(p.x) - a * 0.94, p.y + a * 0.34, p.z);
  return p.y < -a * 0.34 ? ring : length(tip) - r;
}
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(i.x, i.x + 1.0, i.x, i.x + 1.0) * 127.1 + vec4(i.y, i.y, i.y + 1.0, i.y + 1.0) * 311.7 + i.z * 74.7;
  vec4 lo = fract(sin(a) * 43758.5453), hi = fract(sin(a + 74.7) * 43758.5453);
  vec4 m = mix(lo, hi, f.z);
  vec2 n = mix(m.xz, m.yw, f.x);
  return mix(n.x, n.y, f.y);
}
vec3 paint(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
`;

/** Needs, from the model: `vec2 model(vec3)`, `vec3 skin(vec3, float)`, `float shine(float)`, `vec3 finish(...)`, `LOOK`, `MIDDLE`, `HALF`,
 *  `DENT`, `SHADOW`, `INK`, `FLOOR`. */
export const STUDIO = `
/* Four nearby points, in a loop, so the model is written into the shader once rather than four times. */
vec3 facing(vec3 p) {
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++) {
    vec3 e = vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) * 2.0 - 1.0;
    n += e * model(p + e * 0.0014).x;
  }
  return normalize(n);
}

/* Where a ray goes in and out of the box everything fits in. */
vec2 through(vec3 ro, vec3 rd) {
  vec3 m = 1.0 / rd, n = m * (ro - MIDDLE), k = abs(m) * HALF;
  vec3 a = -n - k, b = -n + k;
  return vec2(max(max(a.x, a.y), a.z), min(min(b.x, b.y), b.z));
}

/* How much of a large, soft light gets here. */
float lit(vec3 ro) {
  vec2 box = through(ro, LIGHT);
  if (box.x > box.y || box.y < 0.0) return 1.0;
  float s = 1.0, t = max(box.x, 0.02);
  for (int i = ZERO; i < 26; i++) {
    float h = model(ro + LIGHT * t).x;
    s = min(s, 0.5 + 0.5 * h / (0.16 * t + 0.012));
    if (s < 0.0 || t > box.y) break;
    t += clamp(h * 0.8, 0.025, 0.12);
  }
  s = max(s, 0.0);
  return s * s * (3.0 - 2.0 * s);
}

/* How boxed in this spot is. */
float open(vec3 p, vec3 n) {
  float a = 0.0, w = 1.0;
  for (int i = ZERO + 1; i <= 4; i++) {
    float h = 0.055 * float(i * i) * 0.55;
    a += (h - model(p + n * h).x) * w / h;
    w *= 0.62;
  }
  return clamp(1.0 - a * 0.36, 0.0, 1.0);
}

vec3 shade(vec3 p, vec3 rd, float id) {
  vec3 table = vec3(u[3], u[4], u[5]);
  vec3 n = facing(p);
  float gloss = shine(id);

  /* Thumbed, not turned on a lathe. */
  vec2 e = vec2(0.02, 0.0);
  float g0 = grain(p * 7.0) + 0.45 * grain(p * 23.0);
  vec3 dent = vec3(
    grain((p + e.xyy) * 7.0) + 0.45 * grain((p + e.xyy) * 23.0),
    grain((p + e.yxy) * 7.0) + 0.45 * grain((p + e.yxy) * 23.0),
    grain((p + e.yyx) * 7.0) + 0.45 * grain((p + e.yyx) * 23.0)) - g0;
  vec3 m = normalize(n - (dent - n * dot(dent, n)) * DENT * (1.0 - gloss));

  vec3 base = skin(p, id) * (0.97 + 0.05 * g0);
  float nl = dot(m, LIGHT);
  float wrap = clamp((nl + 0.3) / 1.3, 0.0, 1.0);
  float sun = wrap * mix(1.0, lit(p + n * 0.012), clamp(nl * 4.0 + 0.6, 0.0, 1.0));
  float air = open(p, n);
  float up = 0.5 + 0.5 * m.y;

  vec3 sky = mix(table * 0.62, vec3(0.86, 0.9, 1.0), up);
  vec3 c = base * (sky * air * 0.62 + vec3(1.0, 0.955, 0.89) * sun * 1.02);
  /* Light gets a little way in, so the edge of a shadow glows with the color of the clay. */
  c += base * base * vec3(1.0, 0.5, 0.36) * (1.0 - abs(wrap * 2.0 - 0.7)) * 0.16 * air * (1.0 - gloss);
  /* A card held up beside the camera, so faces are never in the dark. */
  c += base * clamp(dot(m, -rd), 0.0, 1.0) * 0.14;
  float rim = pow(1.0 - clamp(dot(m, -rd), 0.0, 1.0), 3.5);
  c += mix(table, vec3(1.0), 0.5) * rim * 0.16 * air;
  float glint = max(dot(m, normalize(LIGHT - rd)), 0.0);
  c += vec3(1.0) * sun * (pow(glint, 14.0) * 0.05 + pow(glint, 260.0) * 1.6 * gloss + pow(glint, 40.0) * 0.2 * gloss);
  c = finish(c, p, m, rd, id, air);
  return pow(c / (1.0 + c * 0.12), vec3(1.0 / 2.2));
}

/* One pixel: where it is on the table, one unit to every hundred points, and how big it is. */
vec4 photograph(vec2 at, float px) {
  float cy = cos(u[0]), sy = sin(u[0]), cp = cos(u[1]), sp = sin(u[1]);
  vec3 f = -vec3(sy * cp, sp, cy * cp), r = vec3(cy, 0.0, -sy);
  vec3 ro = LOOK - f * AWAY;
  vec3 rd = normalize(r * at.x + cross(r, f) * at.y + f * AWAY);

  float cover = 0.0, id = 0.0, best = 1e9, t = 0.0, near = 0.0;
  vec2 box = through(ro, rd);
  if (box.x < box.y) {
    t = box.x;
    for (int i = ZERO; i < 84; i++) {
      vec2 h = model(ro + rd * t);
      float k = h.x / (px * t / AWAY);
      if (k < best) { best = k; near = t; id = h.y; }
      if (k < 0.18 || t > box.y) break;
      t += h.x * 0.88;
    }
    cover = clamp(1.15 - best, 0.0, 1.0);
  }

  vec4 c = vec4(0.0);
  if (FLOOR && cover < 0.999 && rd.y < 0.0) {
    vec3 g = ro - rd * (ro.y / rd.y);
    float far = length(g.xz - MIDDLE.xz);
    if (far < 1.5) {
      float dark = (1.0 - lit(g + vec3(0.0, 0.004, 0.0))) * SHADOW;
      float touch = 1.0 - open(g, vec3(0.0, 1.0, 0.0));
      float a = clamp(dark + touch * 0.62 * (1.0 - dark), 0.0, 1.0) * (1.0 - smoothstep(0.75, 1.5, far));
      vec3 ink = pow(vec3(u[3], u[4], u[5]) * INK, vec3(1.0 / 2.2));
      c = vec4(ink * a, a);
    }
  }
  if (cover > 0.0) c = mix(c, vec4(shade(ro + rd * near, rd, id), 1.0), cover);
  return c;
}

/* With the shutter open a little longer, anything crossing the frame smears. One loop, so the photograph is written once. */
vec4 exposure(vec2 at, float px) {
  bool still = abs(u[39]) < 0.004;
  int n = still ? 1 : 5;
  float shake = still ? 0.5 : fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453);
  vec4 c = vec4(0.0);
  for (int i = ZERO; i < n; i++) c += photograph(at + vec2(u[39] * ((float(i) + shake) / float(n) - 0.5), 0.0), px);
  return c / float(n);
}
`;
