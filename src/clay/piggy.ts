/**
 * A pig, facing you, with a slot in its back.
 *
 *  6 lift      7 squash    8 fat       9 ears     10 eyes open   11 happy
 * 12,13 coin   14,15 coin's turn       16 coin size
 * 17,18 pig's turn         19 lean     20-22 clay
 */
export const PIGGY = `
#define LOOK vec3(0.0, 0.9, 0.0)
#define MIDDLE vec3(0.0, 1.2, 0.0)
#define HALF vec3(1.35, 1.3, 0.95)
#define DENT 0.62
#define SHADOW 0.34
#define FLOOR true
#define INK vec3(0.12, 0.085, 0.12)

vec3 pose(vec3 p) {
  p = p * 0.9;
  p.y -= u[6];
  float wide = 1.0 / sqrt(u[7]);
  p = vec3(p.x / wide, p.y / u[7], p.z / wide);
  p.xy = spin(p.xy, u[19]);
  p.xz = turn(p.xz, u[17], u[18]);
  return p;
}

float coin(vec3 p) {
  p -= vec3(u[12], u[13], 0.0);
  p.xz = turn(p.xz, u[14], u[15]);
  p = p.xzy / u[16];
  float d = disc(p, 0.25, 0.042, 0.02);
  d = smax(d, -disc(vec3(p.x, abs(p.y) - 0.05, p.z), 0.195, 0.022, 0.012), 0.015);
  d = smin(d, block(vec3(p.x, abs(p.y) - 0.02, p.z), vec3(0.028, 0.022, 0.1), 0.014), 0.012);
  return d * u[16];
}

vec2 model(vec3 w) {
  vec2 o = vec2(1e3, 0.0);
  if (u[16] > 0.01) {
    float c = coin(w);
    if (c < o.x) o = vec2(c, 4.0);
  }
  vec3 p = pose(w);
  float k = min(u[7], 1.0);
  float f = u[8];

  float b = egg(p - vec3(0.0, 0.66, -0.04), vec3(0.6, 0.545, 0.64) * vec3(f, mix(1.0, f, 0.6), f));
  if (b * k > 0.5) return b * k - 0.18 < o.x ? vec2(b * k - 0.18, 1.0) : o;

  vec3 s = vec3(abs(p.x), p.yz);
  /* Feet. */
  vec3 q = vec3(s.x - 0.28, p.y - 0.13, abs(p.z + 0.02) - 0.29);
  b = smin(b, disc(q, 0.165, 0.14, 0.08), 0.13);
  /* Ears, hinged where they meet the head. */
  q = s - vec3(0.25, 1.08, 0.2);
  q.yz = spin(q.yz, -0.5 - u[9]);
  q.xy = spin(q.xy, 0.42);
  q.y -= 0.12;
  float ear = egg(q, vec3(0.15, 0.2, 0.075));
  ear = smax(ear, -egg(q - vec3(0.0, 0.01, 0.1), vec3(0.1, 0.14, 0.06)), 0.04);
  b = smin(b, ear, 0.07);
  /* Tail. */
  q = p - vec3(0.0, 0.86, -0.7 * f);
  b = smin(b, length(vec2(length(q.xy) - 0.075, q.z - q.x * 0.5)) - 0.034, 0.03);

  float id = 1.0;
  /* Snout. */
  q = p - vec3(0.0, 0.64, 0.6 * f);
  float nose = disc(q.xzy, 0.215, 0.13, 0.07);
  nose = smax(nose, -egg(vec3(s.x - 0.075, q.y, q.z - 0.13), vec3(0.034, 0.055, 0.06)), 0.03);
  if (nose < b) id = 2.0;
  b = smin(b, nose, 0.05);

  /* The slot. */
  b = smax(b, -block(p - vec3(0.0, 1.2 * mix(1.0, f, 0.5), 0.0), vec3(0.28, 0.16, 0.045), 0.03), 0.04);

  /* Eyes: round, shut, or pleased. */
  q = s - vec3(0.25, 0.83, 0.53 * f);
  float eye = u[11] > 0.5
    ? smile(q + vec3(0.0, 0.02, 0.0), 0.075, 0.024, -1.0)
    : egg(q, vec3(0.06, 0.066 * u[10] + 0.012, 0.045));
  if (eye < b) { b = eye; id = 3.0; }

  b *= k * 1.05;
  return b < o.x ? vec2(b, id) : o;
}

vec3 skin(vec3 w, float id) {
  if (id > 3.5) return paint(255.0, 190.0, 62.0);
  if (id > 2.5) return vec3(0.018, 0.008, 0.012);
  vec3 p = pose(w), s = vec3(abs(p.x), p.yz);
  vec3 c = vec3(u[20], u[21], u[22]);
  vec3 deep = c * vec3(0.86, 0.5, 0.52);
  if (id > 1.5) c = mix(c, deep, 0.42);
  /* Inside the slot, the nostrils and the ears. */
  c = mix(c, deep * 0.35, smoothstep(0.02, -0.03, block(p - vec3(0.0, 1.16, 0.0), vec3(0.28, 0.12, 0.05), 0.03)));
  c = mix(c, deep * 0.4, smoothstep(0.028, 0.0, length((vec3(s.x - 0.075, p.y - 0.64, 0.0)) / vec3(1.0, 1.6, 1.0)) - 0.016) * step(0.66, p.z));
  /* Cheeks, warmer when pleased. */
  c = mix(c, deep, smoothstep(0.2, 0.02, length(s - vec3(0.42, 0.7, 0.42))) * (0.35 + 0.4 * u[11]));
  return c;
}

float shine(float id) { return id > 3.5 ? 0.55 : id > 2.5 ? 1.0 : 0.0; }
vec3 finish(vec3 c, vec3 p, vec3 n, vec3 rd, float id, float air) { return c; }
`;
