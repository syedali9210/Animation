/**
 * A drop of liquid metal that can be four icons. Flat shapes are blended into one, given a rounded height,
 * and lit by a studio that isn't there. A hundred points to the unit, y up.
 *
 *  0 time   1 how big a pixel is   2-5 how much of each icon   6 how melted   7,8 the drop being pulled
 *  9 its size   10 the strand to it   11 wobble   12,13 where it was touched   14 how long ago   15 how hard
 *  16 rainbow   17,18 which way it's turned   19 how readily drops join   20-37 six drops: x, y, size
 *  38-40 its color   41 half the picture's width
 */
export const MERCURY = `
float together(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float slab(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}
float strand(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, e = b - a;
  return length(q - e * clamp(dot(q, e) / max(dot(e, e), 0.0001), 0.0, 1.0));
}
float play(vec2 p) {
  vec2 a = vec2(-0.3, 0.44), b = vec2(0.5, 0.0), c = vec2(-0.3, -0.44);
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y) - 0.17;
}
float pause_(vec2 p) {
  return slab(vec2(abs(p.x) - 0.31, p.y), vec2(0.2, 0.6), 0.2);
}
float heart(vec2 p) {
  p = (p + vec2(0.0, 0.62)) / 1.02;
  p.x = abs(p.x);
  float d;
  if (p.y + p.x > 1.0) d = length(p - vec2(0.25, 0.75)) - 0.35355;
  else {
    vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
    d = sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
  }
  return d * 1.02 - 0.12;
}
float star(vec2 p) {
  vec2 k1 = vec2(0.809017, -0.587785), k2 = vec2(-0.809017, -0.587785);
  p.y += 0.04;
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= 0.56;
  vec2 ba = 0.52 * vec2(0.587785, 0.809017) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, 0.56);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y) - 0.15;
}
/* How far outside the metal a point is. */
float metal_(vec2 p) {
  p += u[11] * 0.05 * vec2(sin(p.y * 4.2 + u[0] * 13.0), sin(p.x * 4.8 + u[0] * 11.0));
  p += 0.011 * vec2(sin(p.y * 3.0 + u[0] * 1.4), sin(p.x * 3.4 + u[0] * 1.1));
  float d = u[2] * play(p) + u[3] * pause_(p) + u[4] * heart(p) + u[5] * star(p);
  d = mix(d, length(p) - 0.54, u[6]);
  for (int i = ZERO; i < 6; i++) {
    float r = u[22 + i * 3];
    if (r > 0.001) d = together(d, length(p - vec2(u[20 + i * 3], u[21 + i * 3])) - r, u[19]);
  }
  vec2 pulled = vec2(u[7], u[8]);
  if (u[9] > 0.001) d = together(d, length(p - pulled) - u[9], u[19] * 0.9);
  if (u[10] > 0.001) d = together(d, strand(p, vec2(0.0), pulled) - u[10], u[19] * 0.8);
  return d;
}
/* Rounded at the rim, nearly flat on top. */
float rise(vec2 p) {
  float x = clamp(-metal_(p) / 0.34, 0.0, 1.0);
  return 0.34 * sqrt(1.0 - (1.0 - x) * (1.0 - x));
}
/* What it's standing in: a dark room with a pale horizon and a few long lights. */
vec3 studio_(vec3 r) {
  float y = r.y + 0.05 * sin(r.x * 4.0 + u[0] * 0.5);
  vec3 sky = mix(vec3(0.74, 0.8, 0.9), vec3(0.02, 0.025, 0.045), smoothstep(0.0, 0.62, y));
  vec3 ground = mix(vec3(0.006, 0.006, 0.01), vec3(0.3, 0.22, 0.17), smoothstep(-0.12, -0.95, y));
  vec3 c = mix(ground, sky, smoothstep(-0.035, 0.035, y));
  c += vec3(1.0, 0.97, 0.93) * 2.6 * smoothstep(0.52, 0.6, y) * smoothstep(0.95, 0.85, y) * smoothstep(0.75, 0.55, abs(r.x + 0.12));
  c += vec3(0.8, 0.9, 1.0) * 1.5 * smoothstep(0.12, 0.02, abs(r.x - 0.74 + y * 0.1)) * smoothstep(-0.75, -0.2, y);
  c += vec3(1.0, 0.62, 0.36) * 0.9 * smoothstep(0.16, 0.02, abs(r.x + 0.8)) * smoothstep(-0.8, -0.1, y);
  return c;
}
vec4 surface(vec2 uv) {
  vec2 p = (uv - 0.5) * 2.0 * u[41];
  float d = metal_(p);
  vec3 tint = vec3(u[38], u[39], u[40]);
  float air = exp(-max(d, 0.0) * 5.5);
  vec3 hue = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + p.x * 0.35 - p.y * 0.25 + u[0] * 0.05));
  vec3 halo = hue * tint * air * air * 0.05 * (0.4 + u[16]);
  float edge = max(abs(p.x), abs(p.y)) / u[41];
  halo *= smoothstep(1.0, 0.8, edge);
  if (d > u[1]) return vec4(halo, 0.0);

  /* Which way the surface faces, felt out over a little area so nothing has a crease. */
  vec2 g = vec2(0.0);
  for (int i = ZERO; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.2;
    vec2 o = vec2(cos(a), sin(a));
    g += o * (rise(p + o * 0.035) / 0.035 + rise(p + o * 0.09) / 0.09);
  }
  g *= 0.125;
  vec2 away = p - vec2(u[12], u[13]);
  float far = length(away), front = far - u[14] * 1.9;
  g += away / max(far, 0.01) * u[15] * sin(far * 26.0 - u[14] * 30.0) * exp(-front * front * 9.0) * 0.9;
  g += 0.045 * vec2(sin(p.y * 5.0 + p.x * 2.0 + u[0] * 0.8), cos(p.x * 5.4 - p.y * 1.6 + u[0] * 0.7));

  vec3 n = normalize(vec3(-g * 0.92, 1.0));
  vec3 look = normalize(vec3(p * 0.34 + vec2(u[17], u[18]), -1.0));
  vec3 r = look - 2.0 * dot(look, n) * n;
  float facing = clamp(-dot(look, n), 0.0, 1.0), rim = 1.0 - facing;

  /* Colors part a little, the way they do at the edge of anything polished. */
  vec3 c = vec3(studio_(normalize(r + vec3(0.02, 0.012, 0.0) * u[16])).x, studio_(r).y, studio_(normalize(r - vec3(0.02, 0.012, 0.0) * u[16])).z);
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (rim * 1.5 + p.y * 0.3 + p.x * 0.16 + u[0] * 0.04 + vec3(0.0, 0.33, 0.67)));
  c *= mix(vec3(1.0), film * 1.7, u[16] * smoothstep(0.02, 0.75, rim));
  c += film * u[16] * rim * rim * 0.4;
  c *= tint;
  c = c * 1.18 / (1.0 + c * 0.42);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float alpha = smoothstep(u[1], -u[1], d);
  return vec4(c * alpha + halo * (1.0 - alpha), alpha);
}
`;
