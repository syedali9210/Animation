/**
 * A present: a box, a lid, a ribbon tied around both, and a bow that moves like it's alive.
 *
 *  6 slide     7 lift      8 squash    9,10 turn   11 tip     12 sway     13 how tied the bow is
 * 14 lid up   15 lid x    16 lid turn 17 lid tilt  18 open    19 glow     26 lid z
 * 20-22 paper 23-25 ribbon
 * 27-38 three balloons: x, y and tilt on the picture, then how full of air
 * 40 how far they've risen   41 show everything, the box or the balloons   42 how big the balloons are
 */
export const GIFT = `
#define LOOK vec3(0.0, 0.6, 0.0)
#define MIDDLE vec3(u[6], 0.8 + u[18] * 1.1, 0.0)
#define HALF vec3(1.4 + u[18] * 1.3, 1.1 + u[18] * 1.35, 1.2 + u[18] * 0.7)
#define DENT 0.16
#define SHADOW 0.4
#define FLOOR (u[41] < 1.5)
#define INK vec3(0.10, 0.085, 0.17)

vec3 pose(vec3 p) {
  p.x -= u[6];
  p.y -= u[7];
  /* It tips over its leading edge, wherever that has turned to. */
  float edge = 0.56 * (abs(u[9]) + abs(u[10])) * sign(u[11]);
  p.x -= edge;
  p.xy = spin(p.xy, u[11]);
  p.x += edge;
  float wide = 1.0 / sqrt(u[8]);
  p = vec3(p.x / wide, p.y / u[8], p.z / wide);
  p.xz = turn(p.xz, u[9], u[10]);
  return p;
}
vec3 lid(vec3 p) {
  p -= vec3(u[15], u[14] + 0.83, u[26]);
  p.xz = spin(p.xz, u[16]);
  p.xy = spin(p.xy, u[17]);
  return p;
}
float band(vec3 p) { return min(abs(p.x), abs(p.z)); }

/* From the top of the lid. */
float bow(vec3 t) {
  float tied = u[13];
  t.xy = spin(t.xy, u[12] * 0.6);
  float d = egg(t - vec3(0.0, 0.055, 0.0), vec3(0.1, 0.075, 0.1));

  /* Two loops. Each is a flat ring, pinched where it meets the knot. */
  vec3 s = vec3(abs(t.x), t.yz);
  float flop = u[12] * sign(t.x) * 0.5;
  vec2 e = spin(s.xy - vec2(0.04, 0.06), -0.5 - flop - 0.25 * (tied - 1.0));
  float reach = 0.1 + 0.18 * tied;
  e.x -= reach;
  float out_ = clamp((e.x + reach) / (2.0 * reach), 0.0, 1.0);
  vec2 r = vec2(reach, 0.06 + 0.1 * tied);
  vec2 f = vec2(e.x, e.y / mix(0.4, 1.0, smoothstep(0.0, 0.75, out_)));
  float a = length(f / r);
  float ring = a * (a - 1.0) / max(length(f / (r * r)), 0.001);
  float w = mix(0.05, 0.125, smoothstep(0.0, 0.55, out_));
  vec2 q = vec2(abs(ring) - 0.006, abs(s.z - 0.12 * out_ * out_) - w);
  float loop_ = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - 0.011;
  d = smin(d, loop_ * 0.6, 0.03);

  /* Four tails, lying where they fell. */
  for (int i = ZERO; i < 2; i++) {
    vec3 v = s;
    v.z *= i == 0 ? 1.0 : -1.0;
    v.xz = spin(v.xz, i == 0 ? 0.5 : 0.85);
    float far_ = i == 0 ? 0.5 : 0.36;
    far_ *= mix(0.8, 1.0, tied);
    float y = 0.012 + (0.045 + 0.05 * abs(u[12])) * sin(clamp(v.z / far_, 0.0, 1.0) * 5.2) * (1.0 - 0.4 * v.z / far_);
    float tail = block(vec3(v.x, v.y - max(y, 0.012), v.z - far_ * 0.5), vec3(0.06 + 0.04 * clamp(v.z / far_, 0.0, 1.0), 0.012, far_ * 0.5), 0.01);
    tail = max(tail, v.z - far_ + (0.1 - abs(v.x)) * 0.75);
    d = smin(d, tail * 0.75, 0.012);
  }
  return d;
}

/* A piece of a circle, as a line: how far round it's centered, and how far it reaches each way. */
float arc(vec2 p, float r, float at, float reach) {
  p = spin(p, -at);
  p.y = abs(p.y);
  return atan2(p.y, p.x) < reach ? abs(length(p) - r) : length(p - r * vec2(cos(reach), sin(reach)));
}
float stick(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0));
}
/* $, 5 and 0, drawn with one line each. */
/* Two strokes, blown up until they run into each other. How far from the middle of the tube, and from the line it follows. */
vec2 both(vec2 a, vec2 b, float k) { return vec2(smin(a.x, b.x, k), min(a.y, b.y)); }
vec2 puff(float line, float z) { return vec2(length(vec2(line, z)), line); }
vec2 digit(vec2 p, float z, int which) {
  if (which == 0) {
    vec2 s = both(puff(arc(p - vec2(0.0, 0.17), 0.17, 2.5, 2.1), z), puff(arc(p + vec2(0.0, 0.17), 0.17, -0.64, 2.1), z), 0.05);
    return both(s, both(puff(stick(p, vec2(0.0, 0.34), vec2(0.0, 0.46)), z), puff(stick(p, vec2(0.0, -0.34), vec2(0.0, -0.46)), z), 0.01), 0.055);
  }
  if (which == 1) {
    vec2 s = both(puff(stick(p, vec2(-0.155, 0.36), vec2(0.17, 0.36)), z), puff(stick(p, vec2(-0.155, 0.36), vec2(-0.175, 0.03)), z), 0.07);
    return both(s, puff(arc(p + vec2(0.0, 0.13), 0.215, -0.15, 2.35), z), 0.07);
  }
  return puff(abs(stick(p, vec2(0.0, -0.14), vec2(0.0, 0.14)) - 0.2), z);
}
/* Where a point is on the picture, and how far it has come toward you. */
vec3 pictured(vec3 w) {
  float cy = cos(u[0]), sy = sin(u[0]), cp = cos(u[1]), sp = sin(u[1]);
  vec3 f = -vec3(sy * cp, sp, cy * cp), r = vec3(cy, 0.0, -sy), v = w - LOOK;
  return vec3(dot(v, r), dot(v, cross(r, f)), -dot(v, f));
}
float balloons(vec3 w) {
  vec3 v = pictured(w);
  v.z -= u[40];
  v /= u[42];
  float d = 1e3;
  for (int i = ZERO; i < 3; i++) {
    int k = 27 + i * 4;
    float full = u[k + 3];
    if (full > 0.02) {
      vec2 at = vec2(u[k], u[k + 1]);
      vec2 q = spin(v.xy - at, u[k + 2]) / (0.35 + 0.65 * full);
      vec2 line = digit(q, v.z * 0.92, i);
      /* Foil: fat, with a seam pressed flat all the way round. */
      float fat = 0.128 * full;
      float tube = line.x - fat;
      float seam = max(line.y - fat - 0.014, abs(v.z) - 0.006);
      d = min(d, min(tube, seam) * (0.35 + 0.65 * min(full, 1.0)));
    }
  }
  return d * 0.9 * u[42];
}

vec2 model(vec3 w) {
  vec2 o = vec2(1e3, 6.0);
  if (u[18] > 0.001 && u[41] != 1.0) o.x = balloons(w);
  if (u[41] > 1.5) return o;

  vec3 p = pose(w);
  float k = min(u[8], 1.0);
  float hull = u[18] > 0.001 ? -1.0 : block(p - vec3(0.0, 0.66, 0.0), vec3(0.64, 0.7, 0.64), 0.1);
  if (hull > 0.35) return vec2(hull * k - 0.1, 1.0);

  /* The box, and what it's lined with. */
  vec3 q = p - vec3(0.0, 0.4, 0.0);
  float b = block(q, vec3(0.56, 0.4, 0.56), 0.05);
  float id = 1.0;
  float tape = max(block(q, vec3(0.568, 0.402, 0.568), 0.055), band(p) - 0.09);
  if (u[18] > 0.001) {
    float cut = block(p - vec3(0.0, 0.66, 0.0), vec3(0.5, 0.42, 0.5), 0.04);
    b = smax(b, -cut, 0.03);
    tape = max(tape, -cut);
    float tray = block(p - vec3(0.0, 0.34, 0.0), vec3(0.505, 0.2, 0.505), 0.03);
    if (tray < b) { b = tray; id = 4.0; }
  }
  if (tape < b) { b = tape; id = 2.0; }

  /* The lid. */
  q = lid(p);
  if (u[14] < 3.4) {
    float l = block(q, vec3(0.61, 0.135, 0.61), 0.06);
    if (u[18] > 0.001) l = smax(l, -block(q + vec3(0.0, 0.1, 0.0), vec3(0.57, 0.135, 0.57), 0.03), 0.02);
    if (l < b) { b = l; id = 3.0; }
    tape = max(block(q, vec3(0.618, 0.143, 0.618), 0.066), band(q) - 0.09);
    if (tape < b) { b = tape; id = 2.0; }
    vec3 top = q - vec3(0.0, 0.135, 0.0);
    if (top.y > -0.1) {
      float knot = bow(top);
      if (knot < b) { b = knot; id = 2.0; }
    }
    /* A tag, with a face on it. */
    vec3 g = top - vec3(0.36, 0.022, 0.4);
    g.xz = spin(g.xz, -0.38 + u[12] * 0.4);
    g.xy = spin(g.xy, -0.05);
    float tag = block(g, vec3(0.15, 0.012, 0.1), 0.012);
    if (tag < b) { b = tag; id = 5.0; }
  }
  b *= k * 0.92;
  return b < o.x ? vec2(b, id) : o;
}

vec3 skin(vec3 w, float id) {
  if (id > 5.5) return vec3(0.0);
  vec3 p = pose(w);
  vec3 paper = vec3(u[20], u[21], u[22]), silk = vec3(u[23], u[24], u[25]);
  if (id > 4.5) {
    vec3 g = lid(p) - vec3(0.36, 0.157, 0.4);
    g.xz = spin(g.xz, -0.38 + u[12] * 0.4);
    float eyes = length(vec2(abs(g.x - 0.02) - 0.035, g.z + 0.02)) - 0.013;
    float grin = abs(length(g.xz - vec2(0.02, 0.0)) - 0.042) - 0.009;
    grin = max(grin, 0.012 - g.z);
    float hole = length(g.xz - vec2(-0.115, 0.0)) - 0.014;
    return mix(vec3(0.95, 0.93, 0.9), silk * 0.8, smoothstep(0.004, -0.004, min(min(eyes, grin), hole)));
  }
  if (id > 3.5) return mix(vec3(0.93, 0.91, 0.92), vec3(2.6, 2.1, 1.7), u[19]);
  if (id > 2.5) return paper * 1.04;
  if (id > 1.5) {
    vec3 q = u[14] > 0.01 || p.y > 0.695 ? lid(p) : p;
    float m = band(q);
    float run = abs(q.x) < abs(q.z) ? q.z + q.y : q.x + q.y;
    /* Stitched along both edges. */
    float stitch = smoothstep(0.006, 0.002, abs(m - 0.073)) * smoothstep(-0.2, 0.3, sin(run * 95.0));
    return mix(silk, silk * 0.35 + 0.6, stitch * step(abs(q.y), 0.6) * 0.8) * (0.94 + 0.06 * sin(run * 260.0));
  }
  return paper * mix(0.74, 1.0, smoothstep(0.0, 0.7, p.y));
}

/* The balloons are a mirror, with a sunset in front of it. */
vec3 finish(vec3 c, vec3 p, vec3 n, vec3 rd, float id, float air) {
  if (id < 5.5) return c;
  float cy = cos(u[0]), sy = sin(u[0]), cp = cos(u[1]), sp = sin(u[1]);
  vec3 f = -vec3(sy * cp, sp, cy * cp), r = vec3(cy, 0.0, -sy), up = cross(r, f);
  vec3 v = pictured(p) / u[42];
  n = normalize(n + 0.05 * (vec3(grain(v * 17.0), grain(v * 17.0 + 9.0), grain(v * 17.0 + 21.0)) - 0.5));
  vec3 b = reflect(rd, n);
  float y = dot(b, up) + 0.18 * dot(b, r) + 0.12 * sin(dot(b, r) * 5.0);
  vec3 s = mix(vec3(0.05, 0.02, 0.2), vec3(0.42, 0.06, 0.5), smoothstep(-1.0, -0.4, y));
  s = mix(s, vec3(1.0, 0.14, 0.2), smoothstep(-0.45, -0.12, y));
  s = mix(s, vec3(1.0, 0.46, 0.1), smoothstep(-0.12, 0.12, y));
  s = mix(s, vec3(1.0, 0.92, 0.78), smoothstep(0.12, 0.3, y));
  s = mix(s, vec3(0.5, 0.46, 1.0), smoothstep(0.36, 0.7, y));
  s = mix(s, vec3(0.16, 0.12, 0.62), smoothstep(0.75, 1.0, y));
  float box = smoothstep(0.82, 0.9, dot(b, LIGHT)) + 0.7 * smoothstep(0.1, 0.0, abs(dot(b, r) - 0.62)) * smoothstep(0.75, 0.45, abs(dot(b, up)));
  return s * (0.45 + 0.55 * air) + vec3(1.0, 0.97, 0.94) * box * 1.1 * air;
}

float shine(float id) { return id > 5.5 ? 1.0 : id > 4.5 ? 0.0 : id > 3.5 ? 0.0 : id > 2.5 ? 0.06 : id > 1.5 ? 0.08 : 0.04; }
`;
