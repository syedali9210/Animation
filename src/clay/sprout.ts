/**
 * A pot, asleep, and what comes out of it when someone waters it.
 *
 *  6 squash    7 lift      8 eyes open  9 happy   10 grown   11 bend   12,13 leaves   14 bloom
 * 15 cloud x  16 cloud y  17 cloud size 18 cloud squash
 * 19-21 drops 22-24 petals             25,26 turn 27 how far the rain has soaked in
 */
export const SPROUT = `
#define LOOK vec3(0.0, 0.98, 0.0)
#define MIDDLE vec3(0.0, 1.35, 0.0)
#define HALF vec3(1.35, 1.45, 0.75)
#define DENT 0.62
#define SHADOW 0.34
#define FLOOR true
#define INK vec3(0.12, 0.085, 0.12)

vec3 pose(vec3 p) {
  p.y -= u[7];
  float wide = 1.0 / sqrt(u[6]);
  p = vec3(p.x / wide, p.y / u[6], p.z / wide);
  p.xz = turn(p.xz, u[25], u[26]);
  return p;
}
float tall() { return 0.08 + 0.66 * u[10]; }
/* Straighten the stem out, so everything on it can be modelled upright. */
vec3 upright(vec3 p) {
  p.y -= 0.62;
  float y = clamp(p.y, 0.0, 1.0);
  p.x -= u[11] * y * y;
  return p;
}
vec3 bloom(vec3 p) {
  p.y -= tall();
  p.z -= 0.03;
  p.yz = spin(p.yz, 0.32);
  return p;
}

float petals(vec3 q, float s) {
  float a = atan2(q.y, q.x) + 0.5236;
  a -= 1.0472 * floor(a / 1.0472) + 0.5236;
  float r = length(q.xy);
  vec3 e = vec3(r * cos(a) - 0.2 * s, r * sin(a), q.z - r * r * 0.5 / max(s, 0.2));
  return egg(e, vec3(0.15, 0.115, 0.062) * s);
}

vec2 model(vec3 w) {
  vec2 o = vec2(1e3, 0.0);

  if (u[17] > 0.02) {
    vec3 c = (w - vec3(u[15], u[16], 0.0)) / u[17];
    c.y /= u[18];
    c.x *= sqrt(u[18]);
    float d = length(c) - 0.25;
    d = smin(d, length(vec3(abs(c.x) - 0.25, c.y + 0.05, c.z)) - 0.17, 0.1);
    d = smin(d, length(c - vec3(0.1, 0.13, 0.0)) - 0.17, 0.08);
    d = smax(d, -0.16 - c.y, 0.09) * u[17] * 0.85 * min(u[18], 1.0);
    o = vec2(d, 7.0);
  }
  for (int i = ZERO; i < 3; i++) {
    float y = u[19 + i];
    if (y > 0.0) {
      vec3 q = w - vec3(0.17 * (float(i) - 1.0), y, 0.12 - 0.07 * float(i));
      float d = egg(q, vec3(0.03, 0.048, 0.03));
      if (d < o.x) o = vec2(d, 8.0);
    }
  }

  vec3 p = pose(w);
  float k = min(u[6], 1.0);
  float hull = block(p - vec3(0.0, 0.85, 0.0), vec3(0.55, 0.88, 0.5), 0.1);
  if (hull > 0.4) return hull * k - 0.1 < o.x ? vec2(hull * k - 0.1, 1.0) : o;

  /* The pot. */
  float r = length(p.xz);
  vec2 q2 = vec2((r - mix(0.35, 0.47, clamp(p.y / 0.6, 0.0, 1.0))) * 0.98, abs(p.y - 0.31) - 0.31) + 0.07;
  float b = min(max(q2.x, q2.y), 0.0) + length(max(q2, 0.0)) - 0.07;
  b = smin(b, disc(p - vec3(0.0, 0.58, 0.0), 0.54, 0.1, 0.07), 0.04);
  b = smax(b, -disc(p - vec3(0.0, 0.68, 0.0), 0.44, 0.1, 0.04), 0.05);
  float id = 1.0;
  float soil = disc(p - vec3(0.0, 0.56, 0.0), 0.44, 0.08, 0.04) - 0.02 * exp(-r * r * 14.0);
  if (soil < b) { b = soil; id = 2.0; }

  /* Its face. */
  vec3 s = vec3(abs(p.x) - 0.165, p.y - 0.33, p.z - 0.395);
  float face = u[9] > 0.5 ? smile(s + vec3(0.0, 0.01, 0.0), 0.06, 0.021, -1.0)
    : u[8] < 0.12 ? smile(s - vec3(0.0, 0.03, 0.0), 0.058, 0.018, 1.0)
    : egg(s, vec3(0.048, 0.056 * u[8] + 0.01, 0.045));
  vec3 m = vec3(p.x, p.y - 0.24, p.z - 0.405);
  face = min(face, u[9] > 0.5 ? max(length(vec3(m.xy, m.z * 0.6)) - 0.065, m.y) : smile(m - vec3(0.0, 0.03, 0.0), 0.034, 0.014, 1.0));
  if (face < b) { b = face; id = 3.0; }

  /* What grows. */
  if (u[10] > 0.005) {
    vec3 g = upright(p);
    float h = tall();
    float d = pill(g, vec3(0.0, -0.06, 0.0), vec3(0.0, h - 0.02, 0.0), 0.05 - 0.012 * clamp(g.y / h, 0.0, 1.0));
    for (int i = ZERO; i < 2; i++) {
      float side = i == 0 ? 1.0 : -1.0, size = u[12 + i];
      if (size > 0.02) {
        vec3 l = g - vec3(0.0, h * (i == 0 ? 0.36 : 0.58), 0.0);
        l.x *= side;
        l.xy = spin(l.xy, -0.48 * size);
        l.x -= 0.21 * size;
        l.y += l.x * l.x * 0.9;
        l.y -= abs(l.z) * 0.22;
        d = smin(d, egg(l, vec3(0.21, 0.042, 0.115) * size) * 0.85, 0.03);
      }
    }
    vec3 f = bloom(g);
    float bud = egg(f, vec3(0.085, 0.11, 0.085) * (0.35 + 0.65 * min(u[10] * 1.6, 1.0)) * (1.0 - 0.55 * u[14]));
    d = smin(d, bud, 0.04) * 0.9;
    if (d < b) { b = d; id = 4.0; }
    if (u[14] > 0.02) {
      float pt = petals(f - vec3(0.0, 0.0, 0.04), u[14]) * 0.85;
      if (pt < b) { b = pt; id = 5.0; }
      float eye = egg(f - vec3(0.0, 0.0, 0.1 * u[14]), vec3(0.135, 0.135, 0.085) * u[14]);
      if (eye < b) { b = eye; id = 6.0; }
    }
  }
  b *= k * 0.96;
  return b < o.x ? vec2(b, id) : o;
}

vec3 skin(vec3 w, float id) {
  if (id > 7.5) return paint(84.0, 168.0, 255.0);
  if (id > 6.5) return paint(255.0, 252.0, 247.0);
  if (id > 5.5) return paint(255.0, 201.0, 64.0);
  vec3 p = pose(w);
  if (id > 4.5) {
    float r = length(bloom(upright(p)).xy);
    vec3 c = vec3(u[22], u[23], u[24]);
    return mix(c * c, c, smoothstep(0.06, 0.26, r));
  }
  if (id > 3.5) return mix(paint(92.0, 158.0, 74.0), paint(142.0, 198.0, 92.0), clamp((p.y - 0.6) * 1.3, 0.0, 1.0));
  if (id > 2.5) return u[9] > 0.5 && p.y < 0.27 ? vec3(0.16, 0.02, 0.02) : vec3(0.03, 0.012, 0.01);
  if (id > 1.5) return mix(paint(122.0, 80.0, 56.0), paint(74.0, 46.0, 34.0), u[27]);
  vec3 c = paint(238.0, 130.0, 92.0);
  return mix(c, paint(255.0, 84.0, 74.0), smoothstep(0.12, 0.02, length(vec3(abs(p.x) - 0.27, p.y - 0.25, p.z - 0.36))) * (0.4 + 0.4 * u[9]));
}

float shine(float id) { return id > 7.5 ? 0.9 : id > 2.5 && id < 3.5 ? 1.0 : 0.0; }
vec3 finish(vec3 c, vec3 p, vec3 n, vec3 rd, float id, float air) { return c; }
`;
