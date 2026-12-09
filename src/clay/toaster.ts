/**
 * A toaster that takes its job seriously.
 *
 *  6 lift      7 squash    8 shake     9 lean     10 lever down   11 heat
 * 12 eyes open 13 effort  14 happy    15 worried
 * 16 toast up 17,18 toast's turn      19 toast's lean   20 done   21 toast size
 * 22-24 enamel             25,26 toaster's turn
 */
export const TOASTER = `
#define LOOK vec3(0.0, 0.92, 0.0)
#define MIDDLE vec3(0.02, 1.3, 0.0)
#define HALF vec3(1.12, 1.43, 0.95)
#define DENT 0.62
#define SHADOW 0.34
#define FLOOR true
#define INK vec3(0.12, 0.085, 0.12)

vec3 pose(vec3 p) {
  p.x -= u[8];
  p.y -= u[6];
  float wide = 1.0 / sqrt(u[7]);
  p = vec3(p.x / wide, p.y / u[7], p.z / wide);
  p.xy = spin(p.xy, u[9]);
  p.xz = turn(p.xz, u[25], u[26]);
  return p;
}

vec3 slice(vec3 p) {
  p -= vec3(u[8], 0.0, 0.0);
  p.y -= 0.74 + u[16];
  p.xy = spin(p.xy, u[19]);
  p.xz = turn(p.xz, u[17], u[18]);
  return p / u[21];
}
/* The outline of a slice of bread. */
float loaf(vec2 p) {
  vec2 q = abs(p - vec2(0.0, -0.05)) - vec2(0.345, 0.3) + 0.09;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.09;
  return smin(d, length(vec2(abs(p.x) - 0.17, p.y - 0.22)) - 0.215, 0.06);
}

vec2 model(vec3 w) {
  vec2 o = vec2(1e3, 0.0);
  if (u[21] > 0.02) {
    vec3 t = slice(w);
    vec2 q = vec2(loaf(t.xy) + 0.05, abs(t.z) - 0.04);
    float d = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - 0.05;
    float pat = block(t - vec3(0.02, -0.02, 0.09), vec3(0.11, 0.1, 0.045), 0.04);
    o = vec2(d, 5.0);
    if (pat < d) o = vec2(smin(d, pat, 0.02), 6.0);
    o.x *= u[21] * 0.95;
  }

  vec3 p = pose(w);
  float k = min(u[7], 1.0);
  float b = block(p - vec3(0.0, 0.56, 0.0), vec3(0.66, 0.46, 0.4), 0.25);
  if (b * k > 0.5) return b * k - 0.18 < o.x ? vec2(b * k - 0.18, 1.0) : o;

  b = block(vec3(p.x * (1.0 + 0.1 * (p.y - 0.5)), p.y - 0.58, p.z), vec3(0.64, 0.42, 0.37), 0.23);
  float id = 1.0;
  b = smax(b, -block(p - vec3(0.0, 1.0, 0.0), vec3(0.47, 0.34, 0.1), 0.06), 0.05);
  /* The track the lever runs in. */
  b = smax(b, -block(p - vec3(0.66, 0.6, 0.0), vec3(0.07, 0.25, 0.045), 0.035), 0.03);
  /* The tray it stands on. */
  float base = block(p - vec3(0.0, 0.13, 0.0), vec3(0.6, 0.12, 0.33), 0.1);
  if (base < b) id = 2.0;
  b = smin(b, base, 0.035);
  float knob = block(p - vec3(0.76, 0.79 - 0.36 * u[10], 0.0), vec3(0.11, 0.065, 0.13), 0.06);
  if (knob < b) { b = knob; id = 2.0; }

  vec3 q = vec3(abs(p.x) - 0.22, p.y - 0.64, p.z - 0.36);
  float face;
  if (u[14] > 0.5) face = smile(q + vec3(0.0, 0.015, 0.0), 0.07, 0.024, -1.0);
  else if (u[13] > 0.5) {
    vec3 s = vec3(q.x, abs(q.y), q.z * 0.5);
    face = pill(s, vec3(-0.045, 0.0, 0.0), vec3(0.05, 0.05, 0.0), 0.021);
  } else face = egg(q, vec3(0.056, 0.064 * u[12] + 0.012, 0.045));
  q = vec3(p.x, p.y - 0.5, p.z - 0.37);
  float mouth;
  if (u[14] > 0.5) mouth = max(length(vec3(q.xy, q.z * 0.6)) - 0.095, q.y);
  else if (u[15] > 0.5) mouth = smile(q + vec3(0.0, 0.04, 0.0), 0.06, 0.019, -1.0);
  else if (u[13] > 0.5) {
    vec3 s = q;
    s.y += 0.018 * sin(s.x * 60.0);
    s.z *= 0.5;
    mouth = pill(s, vec3(-0.075, 0.0, 0.0), vec3(0.075, 0.0, 0.0), 0.019) * 0.7;
  } else mouth = smile(q - vec3(0.0, 0.045, 0.0), 0.062, 0.019, 1.0);
  if (mouth < face) { face = mouth; id = face < b ? 4.0 : id; }
  else if (face < b) id = 3.0;
  b = min(b, face);

  b *= k * 0.94;
  return b < o.x ? vec2(b, id) : o;
}

vec3 skin(vec3 w, float id) {
  if (id > 5.5) return paint(255.0, 219.0, 92.0);
  if (id > 4.5) {
    vec3 t = slice(w);
    float done = u[20];
    vec3 crumb = mix(paint(255.0, 238.0, 200.0), paint(250.0, 200.0, 118.0), clamp(done, 0.0, 1.0));
    crumb = mix(crumb, paint(66.0, 42.0, 32.0), clamp(done * 2.0 - 2.0, 0.0, 1.0));
    vec3 crust = mix(paint(214.0, 148.0, 78.0), paint(172.0, 98.0, 44.0), clamp(done, 0.0, 1.0));
    crust = mix(crust, paint(38.0, 26.0, 22.0), clamp(done * 2.0 - 2.0, 0.0, 1.0));
    float edge = max(smoothstep(-0.075, -0.035, loaf(t.xy)), smoothstep(0.088, 0.05, abs(t.z)));
    return mix(crumb * (0.86 + 0.28 * grain(t * 26.0)), crust, edge);
  }
  if (id > 3.5) return u[14] > 0.5 ? vec3(0.16, 0.012, 0.02) : vec3(0.02, 0.01, 0.01);
  if (id > 2.5) return vec3(0.02, 0.01, 0.01);
  if (id > 1.5) return paint(255.0, 92.0, 72.0);
  vec3 p = pose(w);
  vec3 c = vec3(u[22], u[23], u[24]);
  c = mix(c, vec3(1.0, 0.16, 0.12), smoothstep(0.13, 0.02, length(vec3(abs(p.x) - 0.36, p.y - 0.52, p.z - 0.36))) * (0.3 + 0.35 * u[14] + 0.3 * u[13]));
  /* The slot glows as it warms. */
  float in_slot = smoothstep(0.03, -0.02, block(p - vec3(0.0, 0.96, 0.0), vec3(0.47, 0.33, 0.1), 0.06));
  vec3 ember = mix(vec3(0.05, 0.03, 0.03), vec3(4.4, 0.9, 0.12), u[11] * smoothstep(1.02, 0.7, p.y));
  c = mix(c, ember + vec3(1.2, 0.3, 0.05) * u[11] * 0.4, in_slot);
  c = mix(c, vec3(0.05, 0.03, 0.03), smoothstep(0.02, -0.02, block(p - vec3(0.64, 0.6, 0.0), vec3(0.06, 0.24, 0.045), 0.035)));
  return c;
}

float shine(float id) { return id > 5.5 ? 0.35 : id > 4.5 ? 0.0 : id > 2.5 ? 1.0 : id > 1.5 ? 0.3 : 0.1; }
vec3 finish(vec3 c, vec3 p, vec3 n, vec3 rd, float id, float air) { return c; }
`;
