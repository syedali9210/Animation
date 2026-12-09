import { SHINE } from "./cap.ts";
import { LIGHT } from "./light.ts";

/**
 * A key, off a keyboard. Black enamel and a gold rim, like everything else, and there's a light on underneath. You're looking at it from
 * a little in front. A hundred points to the unit, y up.
 *
 *  0 time   1 one pixel   2-4 the light under it   5 how bright that is   6 how far down it's pressed   7,8 which two letters   9 from one to the other
 *  10 how much they glow   11 how bright the room is   12 where the lamp's swung to   13 how big   14 its shadow   15,16 which way it's leaning   17 how far up it stands
 *
 * The letters are printed three to a row, and two rows.
 */
export const KEY = LIGHT + SHINE("u[11]", "u[12]", "behind()").replace("\n", "\nvec3 behind() { return vec3(u[2], u[3], u[4]) * u[5]; }\n") + `
float rise() { return u[17] * (1.0 - 0.74 * u[6]); }
/* How far to the side of it, this far up. */
float side(vec2 p, float z) { return slab(p - vec2(0.0, z * rise()), vec2(mix(0.3, 0.244, z * (1.25 - 0.25 * z))), mix(0.085, 0.072, z)); }
vec2 out_(vec2 p, float z) {
  vec2 e = vec2(0.003, 0.0);
  return normalize(vec2(side(p + e.xy, z) - side(p - e.xy, z), side(p + e.yx, z) - side(p - e.yx, z)) + vec2(0.00001));
}
vec3 gold(float rim) { return mix(vec3(1.05, 0.62, 0.22), vec3(1.1, 0.88, 0.56), rim); }
vec4 letter(float i, vec2 q) {
  float row = floor(i / 3.0 + 0.01);
  vec2 c = clamp(q / 0.23, vec2(-0.98), vec2(0.98));
  return look(vec2((i - row * 3.0 - 1.0) * 0.44 + c.x * 0.22, 0.33 - row * 0.66 + c.y * 0.33));
}

vec4 surface(vec2 at) {
  vec2 p = at / u[13];
  float px = u[1] / u[13], top = side(p, 1.0), z = 1.0, near_ = top;
  /* Down the side of it, until you hit it. */
  bool hit = top < 0.0;
  for (int i = ZERO + 1; i <= 16; i++) {
    float s = 1.0 - float(i) / 16.0, d = side(p, s);
    near_ = min(near_, d);
    if (hit) continue;
    z = s;
    if (d > 0.0) continue;
    hit = true;
    float a = s, b = s + 0.0625;
    for (int k = ZERO; k < 6; k++) {
      float m = 0.5 * (a + b);
      if (side(p, m) < 0.0) a = m;
      else b = m;
    }
    z = a;
  }
  float there = ink(near_, px * 1.6), base = side(p, 0.0);
  vec3 c = vec3(0.0), hue = behind();
  if (there > 0.0) {
    vec2 q = p - vec2(0.0, rise()), g = out_(p, z);
    /* Your finger's supposed to end up in the middle, so the middle's the lowest part. */
    vec3 flat_ = normalize(vec3(-q * 0.75 + vec2(u[15], u[16] + 0.06), 1.0)), steep = normalize(vec3(g, 0.34));
    float lip = clamp((top + 0.02) / 0.034, 0.0, 1.0), on = ink(top + 0.02, px * 1.6);
    vec3 n = normalize(mix(flat_, steep, lip * lip * (3.0 - 2.0 * lip))), r = vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0);
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 4.0), metal_ = ink(top - 0.004, px * 1.6) * (1.0 - on);
    /* The top. */
    vec4 w = mix(letter(u[7], q), letter(u[8], q), u[9]);
    vec3 print = pow(w.rgb / max(w.a, 0.01), vec3(2.2));
    vec3 face = vec3(0.0052, 0.0049, 0.0047) * (0.6 + 1.6 * smoothstep(-0.2, 0.26, dot(r.xy, vec2(-0.45, 0.89)))) * u[11];
    face += vec3(1.0, 0.97, 0.94) * u[11] * 0.017 * smoothstep(0.02, 0.4, dot(r.xy, vec2(-0.5, 0.866)));
    face += hue * 0.012 * smoothstep(0.1, -0.24, q.y);
    face = mix(face, print * 1.7, w.a) + print * w.a * u[10] * mix(vec3(1.0), hue + vec3(0.35), 0.5);
    /* Round the edge of it. */
    vec3 ring = (around(r, 0.12) * 1.25 + ringed(r) * 1.0 + vec3(0.05) * u[11]) * gold(rim) + hue * gold(rim) * 0.16 * smoothstep(0.2, -0.7, n.y);
    /* And down the sides, which is where the light gets out. */
    float low = exp(-z * 3.2), front = smoothstep(0.2, -0.9, g.y);
    vec3 skirt = vec3(0.0042, 0.004, 0.004) * u[11] * (0.6 + 0.9 * max(dot(steep, normalize(vec3(-0.4, 0.6, 0.6))), 0.0)) + around(vec3(2.0 * steep.z * steep.xy, 2.0 * steep.z * steep.z - 1.0), 0.5) * 0.02;
    skirt += hue * (0.2 * low + 0.02) * (0.55 + 0.45 * front) + vec3(0.02) * u[11] * bell((z - 0.93) / 0.05) * front;
    c = mix(mix(skirt, ring, metal_), face, on);
  }
  /* Whatever gets out from underneath. */
  float gap = max(base, 0.0);
  vec3 leak = hue * (0.9 * exp(-gap / 0.014) + 0.14 * exp(-gap / 0.05));
  vec3 lit = film(c, at) * there;
  float dark = u[14] * bell(max(side(p + vec2(0.0, 0.05), 0.0), 0.0) / 0.1) * smoothstep(0.66, 0.5, max(abs(at.x), abs(at.y)));
  vec3 spill = pow(vec3(1.0) - exp(-leak), vec3(0.4545)) * smoothstep(0.24, 0.0, gap) * smoothstep(0.24, 0.0, gap);
  float glare = max(spill.r, max(spill.g, spill.b));
  return vec4(lit + spill * (1.0 - there), there + (1.0 - there) * max(dark * (1.0 - glare), glare * 0.5));
}
`;
