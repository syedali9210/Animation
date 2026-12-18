/*
 * The gold app's stage, in one picture: a sheet of ruled paper, an enamel mould, the gold inside it and the stream
 * that feeds it. One lamp, up and to the left, lights everything; molten gold is the only other light in the room.
 *
 * It's Sona's Stage.msl, line for line where it can be. The phone adds a bloom in three more passes. Here the glow
 * is worked out in the same pass, from where the melt and the stream are.
 *
 * One picture comes with it: the hallmark down the left, 640 by 1045, and the readout on the mould's chin to the right
 * of it, 512 by 131. The gram marks beside the window are drawn here.
 */
export const GOLD = `
uniform sampler2D u_image;
uniform float u_level, u_solid, u_heat, u_head, u_tail, u_lamp, u_lift, u_spin, u_strike, u_flash;
uniform float u_focusLow, u_focusHigh, u_focus, u_slosh, u_fresh, u_count, u_shrink, u_scale, u_centre, u_foot;
uniform vec2 u_tilt, u_fly;
uniform float u_layers[24];

#define saturate(x) clamp(x, 0.0, 1.0)
const float A = 0.60, Y0 = -0.66, Y1 = 1.30, FLOOR = -1.46;
const vec3 BAR_C = vec3(0.0, 0.32, 0.0);
const vec3 LAMP = vec3(-3.6, 4.6, 5.2), LAMP_C = vec3(1.0, 0.93, 0.86);

/* ---- noise */

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
/* Smoothstep that may run either way. */
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

/* ---- the picture that comes with it */

float mark(vec2 uv) { return texture(u_image, vec2(clamp(uv.x, 0.0, 1.0) * (640.0 / 1152.0), 1.0 - clamp(uv.y, 0.0, 1.0))).r; }
vec3 readout(vec2 uv) { return texture(u_image, vec2((640.0 + clamp(uv.x, 0.0, 1.0) * 512.0) / 1152.0, 1.0 - clamp(uv.y, 0.0, 1.0) * (131.0 / 1045.0))).rgb; }
/* Gram marks beside the window: one every tenth, the half a little longer. */
float gauge(vec2 p) {
  float i = clamp(floor((p.y + 0.66) / 0.196 + 0.5), 1.0, 9.0);
  float y = -0.66 + i * 0.196, x1 = i == 5.0 ? 0.765 : 0.735;
  float x = clamp(p.x, 0.690, x1);
  float d = length(vec2(p.x - x, p.y - y));
  return (1.0 - smoothstep(0.003, 0.0055, d)) * (i == 5.0 ? 0.9 : 0.5);
}

/* ---- shapes */

float box2(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/* A plate with rounded corners (r) and softened edges (e). */
float plate(vec3 p, vec2 b, float h, float r, float e) {
  float d = box2(p.xy, b, r) + e;
  vec2 w = vec2(d, abs(p.z) - h + e);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - e;
}
float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
float levelY(float l) { return mix(Y0, Y1, l); }

vec3 intoBar(vec3 p) {
  if (u_lift <= 0.0001) return p;
  vec3 q = (p - BAR_C - vec3(u_fly, 0.0) - vec3(0.0, 0.10, 1.15) * u_lift) / u_shrink;
  float c = cos(u_spin), s = sin(u_spin);
  q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z);
  return q + BAR_C;
}

float mouldAt(vec3 p) {
  float t = saturate((p.y + 1.46) / 3.0);
  float w = mix(0.880, 0.850, t);
  vec3 q = p - vec3(0.0, 0.02, -0.02);
  float body = plate(q, vec2(w, 1.48), 0.40, 0.215, 0.060);
  // A fine joint where the mould meets its base.
  body = max(body, -max(abs(p.y + 0.805) - 0.007, -(body + 0.014)));
  // The window the bar is cast in, flared like the mouth of a real mould.
  float flare = saturate((p.z - 0.14) / 0.26) * 0.050;
  float cav = box2(p.xy - vec2(0.0, (Y0 + Y1) / 2.0), vec2(A + flare, (Y1 - Y0) / 2.0 + flare), 0.10 + flare);
  cav = max(cav, -(p.z + 0.11));
  body = smax(body, -cav, 0.035);
  // The pouring mouth.
  float m = length(p.xz) - mix(0.085, 0.20, saturate((p.y - 1.32) / 0.28));
  body = smax(body, -max(m, 1.2 - p.y), 0.03);
  // The readout on the chin.
  float d = max(box2(p.xy - vec2(0.0, -1.10), vec2(0.63, 0.150), 0.075), 0.34 - p.z);
  return smax(body, -d, 0.02);
}

float goldAt(vec3 p) {
  if (u_level < 0.003) return 1e3;
  vec3 q = intoBar(p);
  float d = plate(q - BAR_C, vec2(A, (Y1 - Y0) / 2.0), 0.105, 0.10, 0.018) * u_shrink;
  if (u_level < 0.995) {
    float wave = (u_slosh * q.x * 0.10 + 0.006 * sin(q.x * 9.0 + u_t * 2.1) * step(0.02, u_heat)) * saturate(u_heat * 1.5);
    d = max(d, q.y - levelY(u_level) - wave);
  }
  return d;
}

float streamAt(vec3 p) {
  if (u_tail <= u_head) return 1e3;
  float y = clamp(p.y, u_head, u_tail);
  float fall = saturate((3.2 - y) / 4.0);
  float r = mix(0.042, 0.026, fall) * (1.0 + 0.13 * sin(y * 11.0 + u_t * 26.0) + 0.10 * sin(y * 23.0 + u_t * 41.0));
  r *= smoothstep(0.0, 0.10, u_tail - y + 0.02);
  float foot = exp(-max(p.y - u_head, 0.0) * 26.0) * 0.045;
  return (length(vec3(p.x + 0.006 * sin(p.y * 6.0 + u_t * 8.0), p.y - y, p.z)) - r - foot) * 0.8;
}

/* id: 1 mould, 2 gold, 3 stream */
vec2 world(vec3 p) {
  vec2 r = vec2(mouldAt(p), 1.0);
  float g = goldAt(p); if (g < r.x) r = vec2(g, 2.0);
  float s = streamAt(p); if (s < r.x) r = vec2(s, 3.0);
  return r;
}
float part(vec3 p, float id) { return id < 1.5 ? mouldAt(p) : id < 2.5 ? goldAt(p) : streamAt(p); }
vec3 normalAt(vec3 p, float id) {
  vec2 e = vec2(1.0, -1.0) * 0.0012;
  return normalize(e.xyy * part(p + e.xyy, id) + e.yyx * part(p + e.yyx, id) + e.yxy * part(p + e.yxy, id) + e.xxx * part(p + e.xxx, id));
}

/* ---- light */

float shadow(vec3 p, vec3 l, float far) {
  float r = 1.0, t = 0.04;
  for (int i = 0; i < 22; i++) {
    if (t >= far) break;
    float d = min(mouldAt(p + l * t), u_lift > 0.0 ? goldAt(p + l * t) : 1e3);
    r = min(r, 7.0 * d / t);
    t += clamp(d, 0.05, 0.4);
    if (r < 0.004) break;
  }
  r = saturate(r); return r * r * (3.0 - 2.0 * r);
}
float occlusion(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = 1; i < 5; i++) { float h = 0.055 * float(i); o += (h - min(world(p + n * h).x, h)) * s; s *= 0.75; }
  return saturate(1.0 - 2.6 * o);
}

/* Softboxes as a polished surface sees them. rough melts their edges. */
float panel(vec3 p, vec3 r, vec3 c, vec3 nx, vec3 ny, vec2 size, float rough) {
  vec3 nz = cross(nx, ny);
  float k = dot(c - p, nz) / dot(r, nz);
  if (k < 0.0) return 0.0;
  vec3 h = p + r * k - c;
  vec2 q = abs(vec2(dot(h, nx), dot(h, ny))) - size;
  float e = 0.10 + rough * 2.6;
  return ss(e, -e, q.x) * ss(e, -e, q.y);
}
vec3 room(vec3 p, vec3 r, float rough) {
  vec3 c = mix(vec3(0.030, 0.006, 0.014), vec3(0.16, 0.035, 0.07), smoothstep(-0.7, 0.9, r.y));
  // Off its bed, gold is lit by lamps and not by wine.
  c = mix(c, dot(c, vec3(0.5)) * vec3(1.5, 1.0, 0.62), u_lift * 0.8);
  c += mix(vec3(0.10, 0.018, 0.040), vec3(0.11, 0.06, 0.03), u_lift) * ss(0.1, -0.9, r.z);
  vec3 X = normalize(vec3(0.82, 0.0, 0.57)), Y = normalize(vec3(-0.28, 0.87, 0.40));
  c += LAMP_C * mix(5.2, 1.5, u_lift) * panel(p, r, LAMP, X, Y, vec2(1.5, 1.9), rough);
  // Two long cards beside the camera: they draw the diagonals across a flat face.
  float s = sin(0.42), k = cos(0.42);
  vec3 dx = vec3(k, -s, 0.0), dy = vec3(s, k, 0.0);
  c += vec3(1.0, 0.88, 0.70) * 0.86 * panel(p, r, vec3(-1.35 + u_tilt.x * 1.6, 1.0 + u_tilt.y * 0.8, 8.2), dx, dy, vec2(0.95, 5.0), rough * 0.8);
  c += vec3(1.0, 0.86, 0.74) * 0.62 * panel(p, r, vec3(1.05 + u_tilt.x * 1.6, 0.4 + u_tilt.y * 0.8, 8.2), dx, dy, vec2(0.20, 5.0), rough * 0.6);
  c += mix(vec3(1.0, 0.42, 0.62) * 1.5, vec3(0.85, 0.55, 0.36), u_lift) * panel(p, r, vec3(5.2, 1.4, 1.4), vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0), vec2(1.1, 2.6), rough);
  float az = atan(r.x, r.z);
  float ring = smoothstep(0.30, 1.0, cos(az * 3.0 + 0.7)) * smoothstep(-0.9, 0.5, r.y);
  c += vec3(1.0, 0.90, 0.80) * ring * mix(0.16, 0.95, u_lift);
  c += vec3(0.30, 0.20, 0.14) * smoothstep(-0.5, 0.9, r.z) * smoothstep(-0.30, 0.22, r.y);
  return c * mix(0.10, 1.0, max(u_lamp, u_lift));
}

/* Dull red, orange, yellow, white. */
vec3 heatColour(float t) {
  t = saturate(t);
  vec3 c = mix(vec3(0.42, 0.030, 0.004), vec3(1.9, 0.30, 0.02), smoothstep(0.0, 0.45, t));
  c = mix(c, vec3(3.6, 1.35, 0.16), smoothstep(0.40, 0.78, t));
  return mix(c, vec3(6.2, 4.1, 1.7), smoothstep(0.76, 1.0, t));
}

/* What the melt and the stream throw at a point. */
vec3 glowAt(vec3 p, vec3 n) {
  float melt = max(u_level - u_solid, 0.0) * u_heat;
  vec3 c = vec3(0.0);
  if (melt > 0.0005) {
    vec3 q = vec3(clamp(p.x, -A, A), clamp(p.y, levelY(u_solid), levelY(u_level)), 0.14);
    vec3 l = q - p; float d2 = dot(l, l) + 0.05; l = normalize(l);
    float face = saturate(dot(n, l) * 0.7 + 0.3) * saturate(0.35 + dot(-l, vec3(0.0, 0.0, 1.0)));
    c += vec3(1.0, 0.30, 0.045) * face * (0.10 + 1.1 * sqrt(melt)) / d2 * 0.34 * u_heat;
  }
  if (u_tail > u_head) {
    vec3 q = vec3(0.0, clamp(p.y, u_head, u_tail), 0.0);
    vec3 l = q - p; float d2 = dot(l, l) + 0.05; l = normalize(l);
    c += vec3(1.0, 0.36, 0.07) * saturate(dot(n, l) * 0.7 + 0.3) / d2 * 0.16;
  }
  return c;
}

vec3 fresnel(vec3 f0, float c) { float k = 1.0 - saturate(c); float k2 = k * k; return f0 + (1.0 - f0) * k2 * k2 * k; }

/* ---- the backdrop: a sheet of ruled paper hung behind and rolled out under the mould */

void paperAt(vec3 ro, vec3 rd, out vec3 hit, out vec3 n, out float along) {
  const float back = -2.1, R = 1.5;
  float t = (FLOOR - ro.y) / rd.y;
  n = vec3(0.0, 1.0, 0.0);
  if (rd.y >= 0.0 || ro.z + rd.z * t < back + R) {
    // The roll between floor and wall, then the wall.
    vec2 o = vec2(ro.z - (back + R), ro.y - (FLOOR + R)), d = rd.zy;
    float a = dot(d, d), b = dot(o, d), c = dot(o, o) - R * R;
    float k = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
    vec3 h = ro + rd * k;
    if (h.y < FLOOR + R && h.z < back + R) {
      n = normalize(vec3(0.0, FLOOR + R - h.y, back + R - h.z));
      along = -atan(back + R - h.z, FLOOR + R - h.y) * R;
      hit = h;
    } else {
      hit = ro + rd * ((back - ro.z) / rd.z);
      n = vec3(0.0, 0.0, 1.0);
      along = -1.5708 * R - (hit.y - FLOOR - R);
    }
  } else { hit = ro + rd * t; along = hit.z - (back + R); }
  along += 0.075 * hit.x * hit.x;
}
vec3 paper(vec3 hit, vec3 n, vec2 g, vec2 w) {
  // Lit by the lamp, falling away to the right and down.
  vec3 l = LAMP - hit; float d2 = dot(l, l); l = normalize(l);
  float sh = shadow(hit + n * 0.02, l, 4.5);
  vec2 pc = hit.xy - vec2(-1.5, 2.0);
  float pool = exp(-dot(pc, pc) * 0.17);
  float light = saturate(dot(n, l)) * 30.0 / d2 * (0.10 + 1.75 * pool) * mix(0.16, 1.0, sh) * mix(0.05, 1.0, u_lamp);
  vec3 base = vec3(0.27, 0.020, 0.072);
  vec3 c = base * (light + 0.035 * mix(0.3, 1.0, u_lamp));
  // Ruled lines: pressed in, so one side catches the light.
  vec2 f = abs(fract(g - 0.5) - 0.5);
  float line = max(1.0 - smoothstep(0.0, w.x * 1.3, f.x), 1.0 - smoothstep(0.0, w.y * 1.3, f.y));
  vec2 f2 = abs(fract(g - 0.5 - w * 1.5) - 0.5);
  float lip = max(1.0 - smoothstep(0.0, w.x * 1.2, f2.x), 1.0 - smoothstep(0.0, w.y * 1.2, f2.y));
  c = c * (1.0 - 0.50 * line) + (c + 0.004) * lip * 0.75;
  c *= 0.94 + 0.12 * fbm(g * 9.0);
  c += vec3(0.30, 0.055, 0.035) * 5.0 * glowAt(hit, n) * mix(0.5, 1.0, sh);
  c += (base * 0.35 + vec3(0.10, 0.045, 0.014)) * u_flash * 0.9 * exp(-length(hit - vec3(0.0, 0.4, 0.0)) * 0.55);
  // Contact under the mould.
  float under = box2(hit.xz - vec2(0.0, -0.02), vec2(1.04, 0.38), 0.3);
  if (n.y > 0.5) c *= mix(0.10, 1.0, smoothstep(-0.05, 0.75, under));
  return c;
}

/* ---- gold */

vec3 goldColour(vec3 p, vec3 n, vec3 rd) {
  vec3 q = intoBar(p);
  bool front = q.z > 0.09;
  bool back = q.z < -0.09 && u_strike > 0.001 && u_lift > 0.0;
  float y = (q.y - Y0) / (Y1 - Y0);

  // Which purchase this is.
  int count = int(u_count + 0.5), which = 0;
  for (int i = 0; i < 24; i++) {
    if (i >= count) break;
    if (y > u_layers[i]) which = i + 1; else break;
  }
  float fw = float(which), seed = fw * 7.31, done = u_strike;

  vec3 nq = n;
  float rough = 0.17, shade = 1.0;
  if (front || back) {
    // Cast metal: a slow swell, and the fine skin of cooling.
    vec2 w = vec2(noise(q.xy * vec2(1.5, 1.9) + seed * 0.02) - 0.5, noise(q.xy * vec2(1.3, 2.2) + 9.0 + seed * 0.02) - 0.5);
    vec2 skin = vec2(fbm(q.xy * vec2(9.0, 16.0) + seed) - 0.47, fbm(q.xy * vec2(8.0, 22.0) + seed * 2.0) - 0.47);
    vec2 bump = (w * 0.075 + skin * 0.014 + vec2(0.0, hash(vec2(fw, 5.0)) - 0.5) * 0.018) * (1.0 - done * 0.9);
    // The line each purchase leaves: a shallow lap, dark under, bright over.
    for (int i = 0; i < 24; i++) {
      if (i >= count) break;
      float b = u_layers[i];
      if (b >= u_level - 0.002 || b > 0.995) continue;
      float wob = (noise(vec2(q.x * 3.1, float(i) * 5.7)) - 0.5) * 0.005;
      float d = (y - b - wob) * (Y1 - Y0) / 0.0075;
      float g = exp(-d * d);
      bump.y += -d * g * 0.30 * (1.0 - done);
      shade *= 1.0 - 0.30 * exp(-(d + 0.5) * (d + 0.5) * 0.8) * (1.0 - done);
    }
    // The struck face.
    if (done > 0.001) {
      float side = back ? -1.0 : 1.0;
      vec2 uv = vec2(side * q.x / (2.0 * A) + 0.5, 1.0 - y);
      vec2 px = vec2(1.0 / 640.0, 1.0 / 1045.0);
      float hx = mark(uv + vec2(px.x, 0.0)) - mark(uv - vec2(px.x, 0.0));
      float hy = mark(uv + vec2(0.0, px.y)) - mark(uv - vec2(0.0, px.y));
      bump += vec2(hx * side, -hy) * 0.55 * done;
      float deep = mark(uv);
      shade *= 1.0 - 0.30 * deep * done;
      rough = mix(rough, 0.16, deep * done);
    }
    vec3 add = vec3(bump, 0.0);
    if (u_lift > 0.0001) { float c = cos(-u_spin), k = sin(-u_spin); add.xz = vec2(c * add.x - k * add.z, k * add.x + c * add.z); }
    nq = normalize(n + add);
    rough += 0.05 * hash(vec2(fw, 3.0)) * (1.0 - done);
  }
  vec3 r = reflect(rd, nq);
  vec3 f0 = mix(vec3(1.00, 0.70, 0.25), vec3(1.00, 0.74, 0.32), hash(vec2(fw, 8.0)) * (1.0 - done));
  vec3 env = room(p, r, rough);
  // Inside the mould the gold also sees its walls.
  if (u_lift < 0.5 && front) {
    float edge = min(A - abs(q.x), min(q.y - Y0, Y1 - q.y));
    env = mix(env * 0.35 + vec3(0.05, 0.006, 0.016) * u_lamp, env, smoothstep(0.0, 0.10, edge));
  }
  vec3 c = fresnel(f0, dot(nq, -rd)) * env * shade;
  vec3 l = normalize(LAMP - p);
  float diff = saturate(dot(nq, l));
  c += f0 * vec3(0.52, 0.32, 0.08) * (0.10 + 0.42 * diff) * mix(0.12, 1.0, max(u_lamp, u_lift)) * shade;
  c += f0 * glowAt(p, nq) * 0.6;
  // The blow lights the face from its middle outwards.
  vec2 fc = q.xy - vec2(0.0, 0.6);
  c += vec3(1.5, 0.72, 0.20) * u_flash * (0.10 + 0.85 * exp(-dot(fc, fc) * 1.4)) * shade;

  // Reading a layer: the others step back.
  if (u_focus > 0.001) {
    float inside = smoothstep(u_focusLow - 0.004, u_focusLow + 0.004, y) * ss(u_focusHigh + 0.004, u_focusHigh - 0.004, y);
    c *= mix(1.0, mix(0.30, 1.22, inside), u_focus);
  }

  // Molten.
  if (y > u_solid - 0.22 && u_heat > 0.001) {
    float t = u_t;
    vec2 f = q.xy * vec2(1.9, 2.6);
    float flow = fbm(f + vec2(0.10 * t, -0.16 * t) + 0.9 * fbm(f * 1.4 + vec2(-0.12 * t, 0.07 * t)));
    float depth = (u_level - y) * (Y1 - Y0);
    float side = A - abs(q.x);
    float hot = 0.44 + 0.95 * (flow - 0.42) + 0.30 * exp(-depth * 14.0);
    hot -= 0.22 * exp(-side * 12.0) + 0.14 * exp(-(y - u_solid) * (Y1 - Y0) * 10.0);
    if (!front) hot = 0.80;
    // Setting: heat leaves from the walls inwards.
    float cool = 1.0 - u_heat;
    hot *= smoothstep(0.0, 0.35, u_heat + 0.35 * saturate(side / A) - 0.22 * cool + 0.10 * (flow - 0.5));
    float m = smoothstep(u_solid - 0.004, u_solid + 0.004, y) * smoothstep(0.02, 0.45, u_heat + 0.25 * side / A * u_heat);
    vec3 melt = heatColour(hot * mix(0.55, 1.0, u_heat)) + c * 0.12;
    c = mix(c, melt, m);
    // The set gold just under it is warm.
    float warm = exp(-max(u_solid - y, 0.0) * (Y1 - Y0) * 16.0) * (1.0 - m) * u_heat * step(0.0005, u_level - u_solid);
    c += vec3(1.5, 0.26, 0.03) * warm;
  }
  // The purchase that has just set catches the light once.
  if (u_fresh > 0.001 && u_fresh < 0.999) {
    float z = (q.x + (q.y - 0.3) * 0.4 - mix(-1.2, 1.2, u_fresh)) / 0.16;
    c += f0 * exp(-z * z) * 2.2 * smoothstep(u_solid - 0.5, u_solid, y);
  }
  return c;
}

/* ---- enamel */

vec3 enamel(vec3 p, vec3 n, vec3 rd) {
  vec3 base = mix(vec3(0.070, 0.002, 0.015), vec3(0.300, 0.006, 0.056), smoothstep(-1.5, 1.4, p.y));
  bool cavity = box2(p.xy - vec2(0.0, (Y0 + Y1) / 2.0), vec2(A + 0.03, (Y1 - Y0) / 2.0 + 0.03), 0.12) < 0.0 && p.z < 0.33;
  bool chin = box2(p.xy - vec2(0.0, -1.10), vec2(0.625, 0.146), 0.073) < 0.0 && p.z < 0.355;
  float coat = 1.0;
  if (cavity) { base = vec3(0.075, 0.030, 0.037); coat = 0.5; }   // bare graphite
  if (chin) { base = vec3(0.010, 0.004, 0.006); coat = 0.8; }

  // The die: the hallmark waits, cut backwards, in the wall the gold will set against.
  if (cavity && n.z > 0.8 && p.z < 0.0) {
    vec2 uv = vec2(0.5 - p.x / (2.0 * A), 1.0 - (p.y - Y0) / (Y1 - Y0));
    vec2 px = vec2(1.4 / 640.0, 1.4 / 1045.0);
    vec2 cut = vec2(mark(uv + vec2(px.x, 0.0)) - mark(uv - vec2(px.x, 0.0)), mark(uv + vec2(0.0, px.y)) - mark(uv - vec2(0.0, px.y)));
    n = normalize(n + vec3(cut, 0.0) * 0.9);
    base *= 1.0 - 0.35 * mark(uv);
  }
  // Printed marks on the front face.
  float ink = !cavity && !chin && n.z > 0.8 ? gauge(p.xy) : 0.0;
  vec3 l = LAMP - p; float d2 = dot(l, l); l = normalize(l);
  float sh = shadow(p + n * 0.01, l, 3.0);
  float ao = occlusion(p, n);
  float diff = saturate(dot(n, l));
  vec3 c = base * (diff * sh * 34.0 / d2 * 1.25 + 0.10 * ao * (0.6 + 0.4 * n.y)) * mix(0.08, 1.0, u_lamp);
  // The far side stays in pink half-light.
  c += base * vec3(1.0, 0.5, 0.7) * 0.30 * saturate(n.x * 0.8 + 0.2 * n.y) * ao * u_lamp;
  c = mix(c, vec3(0.90, 0.62, 0.68) * (0.12 + 0.5 * diff * sh) * mix(0.1, 1.0, u_lamp), ink * 0.80);
  // Lacquer.
  vec3 r = reflect(rd, n);
  vec3 f = fresnel(vec3(0.032), dot(n, -rd)) * coat;
  c += f * room(p, r, 0.12) * mix(0.25, 1.0, sh) * ao;
  if (!cavity && !chin) {
    float rim = pow(saturate(dot(n, normalize(vec3(-0.62, 0.74, 0.26)))), 9.0);
    c += vec3(1.0, 0.50, 0.58) * rim * 0.85 * sh * u_lamp * ss(0.985, 0.90, n.z);
  }
  // Grain of the casting.
  c *= 0.96 + 0.08 * hash(floor(p.xy * 420.0));
  c += (base + 0.05) * 5.5 * glowAt(p, n) * (cavity ? 1.7 : 1.0);
  c += (base * 0.4 + vec3(0.035, 0.015, 0.006)) * u_flash * 0.8 * ao;
  if (chin) {
    vec3 t = readout(vec2(p.x / 1.25 + 0.5, (-1.10 - p.y) / 0.32 + 0.5));
    c += t * t * 1.5 * (0.35 + 0.65 * max(u_lamp, 0.4));
  }
  return c;
}

/* ---- what the phone's bloom would add: light in the air around the melt, the stream and the blow */

vec3 halo(vec3 ro, vec3 rd) {
  vec3 c = vec3(0.0);
  float melt = max(u_level - u_solid, 0.0) * u_heat;
  if (melt > 0.0005) {
    vec3 p = ro + rd * ((0.14 - ro.z) / rd.z);
    float lo = levelY(u_solid), hi = levelY(u_level);
    float d = max(box2(p.xy - vec2(0.0, (lo + hi) * 0.5), vec2(A, (hi - lo) * 0.5), 0.0), 0.0);
    c += vec3(1.0, 0.34, 0.05) * (0.12 + 0.9 * sqrt(melt)) * u_heat * (exp(-d * 9.0) * 0.30 + exp(-d * 2.6) * 0.10);
  }
  if (u_tail > u_head) {
    vec3 p = ro + rd * (-ro.z / rd.z);
    float d = length(vec2(p.x, p.y - clamp(p.y, u_head, u_tail)));
    c += vec3(1.0, 0.42, 0.08) * (exp(-d * 18.0) * 0.55 + exp(-d * 4.0) * 0.10);
  }
  if (u_flash > 0.001) {
    vec3 p = ro + rd * ((1.2 * u_lift - ro.z) / rd.z);
    c += vec3(1.0, 0.62, 0.22) * u_flash * exp(-length(p.xy - vec2(0.0, 0.45)) * 1.6) * 0.5;
  }
  return c;
}

vec3 film(vec3 x) { return saturate((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }

void main() {
  // A long lens, a little above, swaying with the phone.
  vec2 q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0) * u_scale;
  const float far = 11.0;
  vec3 ro = vec3(u_tilt.x * 1.35, 1.55 + u_tilt.y * 0.8, far);
  vec3 at = vec3(0.0, u_centre, 0.0);
  vec3 w = normalize(at - ro), r = normalize(cross(w, vec3(0.0, 1.0, 0.0))), up = cross(r, w);
  vec3 rd = normalize(w * length(at - ro) + r * q.x + up * q.y);

  float t = far - 2.1, id = 0.0;
  // The mould's neighbourhood only: outside it there is just paper.
  for (int i = 0; i < 72; i++) {
    vec2 h = world(ro + rd * t);
    if (h.x < 0.0011) { id = h.y; break; }
    t += h.x * 0.92;
    if (t > far + 1.6) break;
  }
  // Where the paper would be, worked out everywhere so its lines can be measured across neighbouring pixels.
  vec3 hit, pn; float along;
  paperAt(ro, rd, hit, pn, along);
  vec2 g = vec2(hit.x, along) / 0.30;
  vec2 gw = max(fwidth(g), 0.004);

  vec3 c;
  if (id < 0.5) c = paper(hit, pn, g, gw);
  else {
    vec3 p = ro + rd * t, n = normalAt(p, id);
    if (id < 1.5) c = enamel(p, n, rd);
    else if (id < 2.5) c = goldColour(p, n, rd);
    else { float e = saturate(dot(n, -rd)); c = heatColour(0.50 + 0.34 * e + 0.07 * sin(p.y * 13.0 + u_t * 30.0)) * 0.9; }
  }
  c += halo(ro, rd);
  c = film(c * 0.92);
  c = pow(c, vec3(1.0 / 2.2));
  c += (hash(uv * 913.0 + fract(u_t)) - 0.5) * 0.014;
  // The picture goes down into the page.
  c = mix(c, vec3(0.051, 0.043, 0.047), smoothstep(u_foot, 1.0, 1.0 - uv.y));
  o = vec4(c, 1.0);
}`;
