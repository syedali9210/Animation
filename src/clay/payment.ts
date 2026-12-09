/**
 * A film behind a payment sheet. It's out of focus until you've paid, and then a wave goes out from the tick and everything it
 * passes is sharp. The words and prices are a picture it's handed, so the wave bends those too. Points are a hundred to the unit
 * from the middle of the phone's screen, y up.
 *
 *  0 time   1 one pixel   2 how far the wave has got   3 how strong it still is   4 how high up it started   5 how much it bends
 *  6 how much is in focus anyway   7 the sheet's top edge   8 how far it's been shaken   9,10 the button's middle
 *  11,12 half its width and height   13 how lit its rim is   14 which way the light is   15 how far round it goes
 *  16 yes   17 no   18 how much of the mark is drawn   19-21 the light
 */
export const PAYMENT = `
float slab(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.x, p.y, p.x) * 0.1031);
  q += dot(q, q.yzx + vec3(33.33));
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float puffs(vec2 p) {
  float n = 0.0, a = 0.5;
  for (int i = ZERO; i < 4; i++) {
    n += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return n;
}

/* The film. Every edge in it knows how out of focus it is, which is a lot quicker than blurring it. */
vec3 sky(vec2 p, float soft) {
  float h = p.y - 0.2;
  vec3 warm = vec3(u[19], u[20], u[21]);
  vec3 c = mix(warm * vec3(1.15, 1.2, 1.5) + vec3(0.04, 0.03, 0.02), warm * vec3(0.9, 0.5, 1.5), smoothstep(0.0, 1.0, h));
  c = mix(c, vec3(0.26, 0.06, 0.25), smoothstep(0.5, 1.9, h));
  c = mix(c, vec3(0.022, 0.026, 0.12), smoothstep(1.2, 3.6, h));
  vec2 to = p - vec2(0.3, 0.86);
  float d = length(to), edge = 0.012 + soft * 0.34;
  c += warm * (0.6 * exp(-d * d * 1.6) + 0.3 * exp(-d * 0.9));
  c = mix(c, vec3(2.6, 1.9, 1.1), (1.0 - smoothstep(0.5 - edge, 0.5 + edge, d)) * smoothstep(-0.2, 0.5, to.y + 0.7) * (1.0 - 0.3 * soft));
  float n = puffs(vec2(p.x * 0.5 + u[0] * 0.018, h * 1.9 - 4.0));
  float there = smoothstep(0.44 - soft * 0.2, 0.7 + soft * 0.2, n) * smoothstep(0.3, 1.0, h) * (1.0 - smoothstep(2.0, 4.2, h));
  float lit = exp(-d * 0.55) * (1.0 - smoothstep(0.45, 0.8, n) * 0.75);
  c = mix(c, vec3(0.075, 0.03, 0.12) + warm * vec3(1.5, 1.0, 1.2) * lit, there * 0.9);
  vec2 cell = floor(p * 9.0);
  float star = hash(cell + vec2(3.0, 71.0));
  vec2 off = fract(p * 9.0) - 0.5 - (vec2(hash(cell), hash(cell + vec2(9.0, 2.0))) - 0.5) * 0.7;
  c += vec3(0.75, 0.8, 1.0) * step(0.82, star) * (1.0 - smoothstep(0.0, 0.09, length(off))) * smoothstep(2.2, 3.4, h) * (0.6 + 0.4 * sin(u[0] * 2.0 + star * 90.0)) * (1.0 - there) * (1.0 - soft);
  return c;
}
vec3 film(vec2 p, float soft) {
  vec3 warm = vec3(u[19], u[20], u[21]);
  float deep = 0.2 - p.y, blur = 0.004 + soft * 0.3, sharp = 1.0 - soft;
  vec3 above = vec3(0.0), below = vec3(0.0);
  if (deep < blur) {
    above = sky(p, soft);
    /* Hills, a long way off. */
    float ridge = 0.34 * (1.0 - smoothstep(-1.9, 0.1, p.x)) * (0.7 + 0.6 * noise(vec2(p.x * 2.3, 1.0))) + 0.05 * noise(vec2(p.x * 7.0, 4.0)) * (1.0 - smoothstep(-0.6, 0.4, p.x));
    float far = 0.13 * smoothstep(0.7, 2.0, p.x) * (0.6 + 0.8 * noise(vec2(p.x * 3.1, 8.0)));
    float edge = 0.006 + soft * 0.16;
    above = mix(above, warm * vec3(0.42, 0.34, 0.6) + vec3(0.03, 0.01, 0.05), smoothstep(-edge, edge, far + deep) * (0.4 + 0.6 * sharp));
    above = mix(above, vec3(0.055, 0.02, 0.06) + warm * 0.08, smoothstep(-edge, edge, ridge + deep));
  }
  if (deep > -blur) {
    /* Rows of ripples, closer together the further out they are. */
    float d = max(deep, 0.0), tall = d + 0.05, row = log(tall) * 7.0;
    float a = noise(vec2(p.x / (0.1 + tall * 0.55) + 3.0, row * 1.5 + u[0] * 0.5)) - 0.5;
    float b = noise(vec2(p.x / (0.04 + tall * 0.2) - u[0] * 0.15, row * 3.4 + u[0] * 0.9)) - 0.5;
    float e = noise(vec2(p.x / (0.03 + tall * 0.09) + u[0] * 0.2, row * 7.0 + u[0] * 1.3)) - 0.5;
    float wave = (a * 0.5 + b * 0.4 + e * 0.25) * smoothstep(0.0, 0.3, d);
    float dull = wave * sharp;
    below = sky(vec2(p.x + dull * 0.4, 0.2 + d * 0.8 + abs(dull) * (0.25 + min(d, 1.2) * 0.8)), soft) * vec3(0.58, 0.52, 0.66) * exp(-d * 0.42);
    below += vec3(0.004, 0.008, 0.03);
    float across = (p.x - 0.3 + dull * 0.5) / (0.3 + d * 0.2), road = exp(-across * across);
    below += (warm * vec3(1.5, 1.3, 1.0) + vec3(0.3, 0.2, 0.1)) * road * mix(smoothstep(0.03, 0.26, wave + 0.06), 0.3, soft) * 1.7 * exp(-d * 0.55);
    below += warm * road * 0.24 * exp(-d * 1.1);
  }
  vec3 c = mix(above, below, smoothstep(-blur, blur, deep));
  /* One boat, in no hurry. */
  vec2 q = (p - vec2(-0.72 + 0.3 * sin(u[0] * 0.07), 0.1 + 0.012 * sin(u[0] * 1.1))) / 0.52;
  float tip = 0.04 * sin(u[0] * 0.9), co = cos(tip), si = sin(tip);
  q = vec2(q.x * co - q.y * si, q.x * si + q.y * co);
  float aa = u[1] / 0.52 + 0.004 + soft * 0.2;
  float hull = max(abs(q.x) - 0.27 - q.y * 0.9, max(q.y - 0.04, -0.05 - q.y));
  float main_ = max(max(0.07 - q.y, q.x), dot(q - vec2(0.0, 0.86), vec2(-0.93, 0.37)));
  float jib = max(max(0.09 - q.y, 0.035 - q.x), dot(q - vec2(0.035, 0.7), vec2(0.9, 0.44)));
  c = mix(c, vec3(0.03, 0.012, 0.035), (1.0 - smoothstep(-aa, aa, hull)) * (0.5 + 0.5 * sharp));
  return mix(c, warm * vec3(0.55, 0.6, 0.8) + vec3(0.1, 0.06, 0.1), (1.0 - smoothstep(-aa, aa, min(main_, jib))) * (0.5 + 0.5 * sharp));
}
vec3 print_(vec3 c) {
  c = vec3(1.0) - exp(-c * 1.3);
  return pow(c, vec3(1.0 / 2.2));
}

/* How far it is to a line that's only been drawn so far. */
float stroke(vec2 p, vec2 a, vec2 b, float go) {
  if (go <= 0.0) return 9.0;
  vec2 d = (b - a) * min(go, 1.0);
  p -= a;
  return length(p - d * clamp(dot(p, d) / dot(d, d), 0.0, 1.0));
}

/* The button, the spinner and the tick, which are all one thing. \`paper\` is what it's on. */
vec3 button(vec2 b, vec3 paper) {
  float aa = u[1], r = u[12], far = length(b);
  float d = slab(b, vec2(u[11], r), min(u[11], r));
  vec3 yes = vec3(0.098, 0.6, 0.333), no = vec3(0.83, 0.2, 0.19);
  vec3 light = mix(mix(pow(vec3(u[19], u[20], u[21]), vec3(1.0 / 2.2)), yes, clamp(u[16], 0.0, 1.0)), no, clamp(u[17], 0.0, 1.0));
  float turn = atan2(b.y, b.x) - u[14];
  float behind = fract(turn / 6.28318), tail = (1.0 - behind) * (1.0 - behind);
  float lobe = mix(0.5 + 0.5 * cos(turn - 0.7), 1.0, u[15]);

  /* It lights up the paper around it. */
  paper = mix(paper, mix(light, vec3(1.0), 0.15), u[13] * 0.5 * lobe * exp(-max(d, 0.0) * 8.0));

  vec3 face = vec3(0.09, 0.078, 0.122) + vec3(0.05) * smoothstep(-r, r, b.y);
  /* The answer spreads from the middle. */
  face = mix(face, yes + vec3(0.05) * b.y / r, 1.0 - smoothstep(-0.03, 0.03, far - u[16] * 0.55 + 0.03));
  face = mix(face, no + vec3(0.05) * b.y / r, 1.0 - smoothstep(-0.03, 0.03, far - u[17] * 0.55 + 0.03));

  float groove = abs(far - r + 0.062), thick = 0.021;
  float ring = 1.0 - smoothstep(thick - aa, thick + aa, groove);
  vec2 head = vec2(cos(u[14]), sin(u[14])) * (r - 0.062);
  float dot_ = 1.0 - smoothstep(thick - aa, thick + aa, length(b - head));
  float lit = max(ring * max(tail, u[15]), dot_);
  face = mix(face, mix(light, vec3(1.0), 0.2 + 0.6 * tail * tail), lit * u[13]);
  face += light * 0.35 * u[13] * lobe * exp(-groove * 22.0);

  vec2 m = b / r;
  float g = u[18], line;
  if (u[17] > u[16]) line = min(stroke(m, vec2(-0.26, 0.26), vec2(0.26, -0.26), g * 2.0), stroke(m, vec2(0.26, 0.26), vec2(-0.26, -0.26), g * 2.0 - 1.0));
  else line = min(stroke(m, vec2(-0.36, -0.01), vec2(-0.1, -0.27), g / 0.35), stroke(m, vec2(-0.1, -0.27), vec2(0.37, 0.26), (g - 0.35) / 0.65));
  face = mix(face, vec3(1.0), (1.0 - smoothstep(0.088 - aa / r, 0.088 + aa / r, line)) * clamp(max(u[16], u[17]), 0.0, 1.0));
  return mix(paper, face, 1.0 - smoothstep(-aa, aa, d));
}

vec4 surface(vec2 p) {
  float inside = 1.0 - smoothstep(-u[1], u[1], slab(p, vec2(1.8, 3.915), 0.55));
  if (inside <= 0.0) return vec4(0.0);

  /* Everything leans away from the wave as it goes by. */
  vec2 away = p - vec2(0.0, u[4]);
  float far = max(length(away), 0.001), s = (far - u[2]) / 0.4;
  float crest = exp(-s * s) * u[3] * smoothstep(0.15, 0.8, far);
  vec2 q = p - away / far * crest * u[5] * smoothstep(-0.9, 0.2, away.y);
  float soft = smoothstep(u[2] - 1.1, u[2] + 0.1, far) * (1.0 - u[6]);

  vec3 c = print_(film(q, soft) * mix(1.0, 0.7, soft) * (1.0 + crest * 0.9));
  c += vec3(1.0, 0.95, 0.85) * crest * 0.16;
  c *= 1.0 - 0.68 * (1.0 - smoothstep(u[7] + 0.1, u[7] + 1.9, q.y));

  float floor_ = -3.835, tall = (u[7] - floor_) * 0.5;
  float d = slab(q - vec2(u[8], floor_ + tall), vec2(1.72, tall), min(0.47, tall));
  c *= 1.0 - 0.3 * exp(-max(d, 0.0) * 4.0);
  vec3 paper = button(q - vec2(u[9] + u[8], u[10]), vec3(1.0) - vec3(0.2, 0.05, 0.13) * crest);
  c = mix(c, paper, 1.0 - smoothstep(-u[1], u[1], d));

  vec4 ink = look(q);
  c = c * (1.0 - ink.a) + ink.rgb;
  c = mix(c, vec3(0.09, 0.08, 0.12), 1.0 - smoothstep(-u[1], u[1], slab(p - vec2(0.0, -3.76), vec2(0.66, 0.025), 0.025)));
  c = mix(c, vec3(0.0), 1.0 - smoothstep(-u[1], u[1], slab(p - vec2(0.0, 3.625), vec2(0.59, 0.17), 0.17)));
  return vec4(c, 1.0) * inside;
}
`;
