import { LIGHT } from "./light.ts";

/**
 * A bit of town, at sunset, with one light moving through it. Streets run along the whole numbers, and there's a building in every
 * square between them. It's the size of the screen.
 *
 *  0 time   1 one pixel   2-4 the light it was   5-7 the light it's turning   8 how far that's got, from home   9-11 where you're looking from
 *  12 which way   13 how far down   14 how long the lens is   15 how far down the screen the middle of the picture is   16 how far along the route they've got
 *  17,18 where that is   19 how bright their lamp is   20 how many windows are lit   21 how big the sun is   22,23 where it is   24-35 the route's six corners, and the last one's home
 *  36 how red the lamp is   37 how much day there is left
 */
export const CITY = LIGHT + `
vec2 home() { return vec2(u[34], u[35]); }
vec3 hue(float far) { return mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), smoothstep(0.5, -0.5, far - u[8])); }
/* How far off the route this is, and how far along it. */
vec2 route(vec2 p) {
  float best = 99.0, at = 0.0, run = 0.0;
  for (int i = ZERO; i < 5; i++) {
    vec2 a = vec2(u[24 + i * 2], u[25 + i * 2]), e = vec2(u[26 + i * 2], u[27 + i * 2]) - a, q = p - a;
    float l = max(length(e), 0.001), k = clamp(dot(q, e) / (l * l), 0.0, 1.0), d = length(q - e * k);
    if (d < best) {
      best = d;
      at = run + k * l;
    }
    run += l;
  }
  return vec2(best, at);
}
/* How tall whatever's in this square is. Nothing tall gets to stand in the way. */
float tall(vec2 c) {
  float a = hash(c * 1.31 + vec2(7.7, 2.1)), h = 0.14 + 1.15 * a * a * a;
  if (hash(c + vec2(41.0, 9.0)) < 0.1) h = 0.015;
  if (h < 0.2) return h;
  return mix(min(h, 0.05 + 0.09 * a), h, smoothstep(0.7, 1.7, route(c + vec2(0.5)).x));
}
/* The air out there, and then the sun in it. */
vec3 air(vec2 p, float high, vec3 tint) {
  float up = p.y - high, day = 0.35 + 0.65 * u[37], far = length(p - vec2(u[22], u[23]));
  vec3 c = tint * day * (0.15 + 0.32 * exp(-max(up, 0.0) * 0.7) + 0.08 * noise(vec2(p.x * 0.6, p.y * 0.9 - u[0] * 0.03)));
  return c + tint * 0.5 * day * exp(-max(far - u[21], 0.0) * 1.5) * step(0.01, u[21]);
}
vec3 sun(vec2 p, vec3 c, vec3 tint) {
  vec2 q = p - vec2(u[22], u[23]);
  float in_ = smoothstep(u[21] + u[1], u[21] - u[1], length(q)) * step(0.01, u[21]), high = q.y / max(u[21], 0.01);
  vec3 hot = mix(vec3(2.3, 1.25, 0.5), vec3(1.9, 1.5, 0.95), u[37]) + tint * 0.5;
  return mix(c, mix(tint * 0.9 + hot * 0.5, hot * 1.3, smoothstep(-1.0, 0.7, high)), in_);
}

vec3 scene(vec2 p) {
  vec2 s = p - vec2(0.0, 3.915 - u[15] * 0.01);
  float cy = cos(u[12]), sy = sin(u[12]), cp = cos(u[13]), sp = sin(u[13]), high = u[14] * sp / cp + 3.915 - u[15] * 0.01;
  vec3 f = vec3(sy * cp, -sp, cy * cp), r = vec3(cy, 0.0, -sy), up = vec3(sy * sp, cp, cy * sp);
  vec3 o = vec3(u[9], u[10], u[11]), d = normalize(f * u[14] + r * s.x + up * s.y);
  vec3 tint = mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), smoothstep(7.0, 17.0, u[8])), haze = air(p, high - 0.9, tint), c = sun(p, haze, tint);
  if (d.y > -0.02) return c;
  vec2 safe = vec2(abs(d.x) < 0.0001 ? 0.0001 : d.x, abs(d.z) < 0.0001 ? 0.0001 : d.z), inv = vec2(1.0) / safe, way = sign(safe);
  float end = min(-o.y / d.y, 26.0), t = max((1.3 - o.y) / d.y, 0.0), hit = end, high_ = 0.0;
  vec2 cell = floor(o.xz + d.xz * t);
  vec3 n = vec3(0.0, 1.0, 0.0);
  bool built = false;
  for (int i = ZERO; i < 24; i++) {
    float h = tall(cell);
    vec2 ta = (cell + vec2(0.17) - o.xz) * inv, tb = (cell + vec2(0.83) - o.xz) * inv, t0 = min(ta, tb), t1 = max(ta, tb);
    float roof = (h - o.y) / d.y, side = max(t0.x, t0.y), in_ = max(side, roof);
    if (in_ < min(min(t1.x, t1.y), end)) {
      hit = in_;
      high_ = h;
      built = true;
      n = roof >= side ? vec3(0.0, 1.0, 0.0) : t0.x > t0.y ? vec3(-way.x, 0.0, 0.0) : vec3(0.0, 0.0, -way.y);
      break;
    }
    vec2 edge = (cell + max(way, vec2(0.0)) - o.xz) * inv;
    if (min(edge.x, edge.y) > end) break;
    if (edge.x < edge.y) cell.x += way.x;
    else cell.y += way.y;
  }
  vec3 at = o + d * hit, g = vec3(0.0);
  vec2 near_ = route(at.xz);
  vec3 here = hue(length(at.xz - home())), cream = vec3(1.0, 0.86, 0.66), glow = mix(here, vec3(2.6, 0.02, 0.04), u[36]);
  float ahead = smoothstep(-0.05, 0.05, near_.y - u[16]), soft = u[1] * hit / u[14] * 1.2;
  vec3 to = vec3(u[17], 0.16, u[18]) - at;
  float lamp = u[19] / (1.0 + 7.0 * dot(to, to)), open = exp(-near_.x * 2.4);
  if (built) {
    vec2 in_ = min(at.xz - cell - vec2(0.17), cell + vec2(0.83) - at.xz);
    bool roof = n.y > 0.5;
    float edge = roof ? min(in_.x, in_.y) : high_ - at.y;
    g = here * (roof ? 0.011 : 0.003 + 0.012 * max(-n.z, 0.0));
    g += here * open * exp(-at.y * 2.2) * (roof ? 0.1 : 0.36) * (0.2 + 0.8 * ahead);
    g += (glow + cream * 0.16 * (1.0 - u[36])) * lamp * max(dot(n, normalize(to)), 0.0) * 1.5;
    g += here * 0.11 * smoothstep(0.008 + soft, 0.008 - soft, edge) * (0.3 + 0.7 * u[37]);
    if (!roof) {
      /* Somebody's in. */
      vec2 w = vec2(abs(n.x) > 0.5 ? at.z - cell.y : at.x - cell.x, at.y) * vec2(15.0, 13.0), wi = floor(w), q = fract(w) - vec2(0.5);
      float who = hash(wi + cell * 3.7 + n.xz * 11.0), pane = smoothstep(0.3 + soft * 14.0, 0.3 - soft * 14.0, max(abs(q.x) * 1.25, abs(q.y)));
      float lit = smoothstep(3.0, -3.0, length(at.xz - home()) - u[8]), on = step(0.95 - 0.16 * (1.0 - u[37]) - 0.5 * u[20] * lit, who) * step(0.05, high_ - at.y);
      g += mix(cream * 0.34, here * 0.9 + cream * 0.2, u[20] * lit) * pane * on * (0.4 + 0.6 * fract(who * 91.0)) * smoothstep(0.05, 0.012, soft);
    }
  } else if (hit < 25.9) {
    vec2 k = abs(fract(at.xz + vec2(0.5)) - vec2(0.5)), lane = fract(at.xz * 6.0);
    float street = min(k.x, k.y), dash = k.x < k.y ? step(0.5, lane.y) : step(0.5, lane.x);
    g = here * (street < 0.12 ? 0.004 : 0.008) + vec3(0.02) * dash * smoothstep(0.007 + soft, 0.007 - soft, street) * step(0.16, max(k.x, k.y));
    /* The way there, and the way they've been. */
    float line = smoothstep(0.045 + soft, 0.045 - soft, near_.x);
    g += here * open * open * (0.04 + 0.32 * ahead);
    g = mix(g, (here * 1.15 + cream * 0.4) * mix(0.1, 1.0, ahead), line);
    g += (glow + cream * 0.16 * (1.0 - u[36])) * exp(-dot(to.xz, to.xz) * 9.0) * u[19];
    /* Home's got the porch light on. */
    float door = length(at.xz - home()), ring = fract(u[0] * 0.5);
    g += here * exp(-door * door * 3.0) * (0.5 + 0.9 * u[20]);
    g += (here + cream * 0.4) * smoothstep(0.03 + soft, 0.03 - soft, abs(door - 0.1 - ring * 0.5)) * (1.0 - ring) * 0.7;
  }
  /* And it's hazy, out that way. */
  float out_ = max(hit - 5.5, 0.0) * 0.085;
  return mix(mix(haze, c, smoothstep(22.0, 26.0, hit)), g, exp(-out_ * out_));
}

vec4 surface(vec2 uv) {
  vec2 p = (uv - vec2(0.5)) * vec2(3.6, 7.83);
  float px = u[1], low = uv.y * 7.83, shade = smoothstep(1.2, 3.5, low);
  if (shade < 0.002) return vec4(0.0, 0.0, 0.0, 1.0);
  vec3 c = (scene(p + vec2(0.25, 0.13) * px) + scene(p - vec2(0.25, 0.13) * px)) * 0.5;
  /* Dark, by the time it gets to your thumb. */
  return vec4(clamp(film(c * shade, p), 0.0, 1.0), 1.0);
}
`;
